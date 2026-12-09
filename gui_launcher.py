#!/usr/bin/env python3
"""Desktop controls for the local ShipCost Optimizer services."""

import os
import sys
import json
import signal
import socket
import threading
import queue
import subprocess
import webbrowser
import tkinter as tk
from tkinter import ttk, messagebox
from tkinter.scrolledtext import ScrolledText

PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
MANAGER_URL = "http://localhost:9000"

# Ensure user binaries and Node 22 (e.g. ~/.nodejs/bin, ~/.local/bin) are prioritized in PATH
extra_bin_dirs = [
    os.path.expanduser("~/.nodejs/bin"),
    os.path.expanduser("~/.local/bin"),
    "/usr/local/bin",
]
current_path = os.environ.get("PATH", "")
path_parts = [p for p in current_path.split(os.pathsep) if p]
for d in reversed(extra_bin_dirs):
    if os.path.isdir(d) and d not in path_parts:
        path_parts.insert(0, d)
os.environ["PATH"] = os.pathsep.join(path_parts)


MANAGER_CONFIG_PATH = os.path.join(PROJECT_DIR, "server-manager", "config.json")


def load_saved_app_config() -> dict:
    """Read saved websiteTitle and appPort from server-manager/config.json."""
    try:
        with open(MANAGER_CONFIG_PATH, "r", encoding="utf-8") as fh:
            data = json.load(fh)
            if isinstance(data, dict):
                return data
    except (OSError, ValueError, TypeError):
        pass
    return {}


def load_saved_app_title() -> str:
    """Read the saved websiteTitle from server-manager/config.json."""
    title = str(load_saved_app_config().get("websiteTitle", "")).strip()
    return title if title else "ShipCost Optimizer"


def load_saved_app_port() -> int:
    """Read the saved appPort (1024-65535) from server-manager/config.json."""
    try:
        port = int(load_saved_app_config().get("appPort", 5173))
        if 1024 <= port <= 65535:
            return port
    except (ValueError, TypeError):
        pass
    return 5173


def is_port_open(port: int, host: str = "127.0.0.1", timeout: float = 0.25) -> bool:
    """Check if a local port is actively accepting connections."""
    for h in [host, "localhost"]:
        try:
            with socket.create_connection((h, port), timeout=timeout):
                return True
        except (socket.timeout, ConnectionRefusedError, OSError):
            continue
    return False


def terminate_process_tree(proc: subprocess.Popen, timeout: float = 2.0):
    """Stop only the process tree started by this launcher."""
    if proc.poll() is not None:
        return
    if sys.platform.startswith("win"):
        subprocess.run(["taskkill", "/pid", str(proc.pid), "/T", "/F"], capture_output=True, text=True)
        return
    try:
        os.killpg(proc.pid, signal.SIGTERM)
    except (ProcessLookupError, PermissionError):
        proc.terminate()
    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            proc.kill()


class ServerManagerGUI:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("ShipCost Optimizer | Local Services")
        self.root.geometry("820x640")
        self.root.minsize(740, 590)

        # Restrained neutral surfaces with a single blue accent.
        self.bg_base = "#F3F5F8"
        self.bg_card = "#FFFFFF"
        self.bg_terminal = "#17212F"
        self.text_main = "#172B4D"
        self.text_muted = "#667085"
        self.brand = "#2457A6"
        self.success = "#17835D"
        self.danger = "#B42318"
        self.warning = "#A15C00"
        self.border = "#DCE2EA"
        self.ui_font = "Segoe UI" if sys.platform.startswith("win") else "TkDefaultFont"

        self.root.configure(bg=self.bg_base)

        # Dictionary of active child processes: { "vite": proc, "manager": proc }
        self.processes = {}
        self.running_vite_port = None
        self._vite_restarting = False
        self.ui_queue = queue.Queue()

        self._setup_styles()
        self._build_ui()

        # Handle window close cleanly
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

        # Start periodic status check
        self.poll_timer = None
        self.check_server_status()
        self.ui_queue_timer = self.root.after(50, self._drain_ui_queue)

        # Auto-start servers on opening if enabled
        self.root.after(300, self._maybe_autostart)

    def _setup_styles(self):
        style = ttk.Style()
        style.theme_use("clam")

        style.configure(".", background=self.bg_base, foreground=self.text_main, font=(self.ui_font, 9))
        style.configure("Card.TFrame", background=self.bg_card, relief="flat")
        style.configure("Base.TFrame", background=self.bg_base)

    def _build_ui(self):
        # Header container
        header_frame = tk.Frame(self.root, bg=self.bg_base)
        header_frame.pack(fill="x", padx=20, pady=(18, 10))

        title_label = tk.Label(
            header_frame,
            text="ShipCost Optimizer",
            font=(self.ui_font, 19, "bold"),
            bg=self.bg_base,
            fg=self.text_main
        )
        title_label.pack(anchor="w")

        subtitle_label = tk.Label(
            header_frame,
            text="Local service controls",
            font=(self.ui_font, 10),
            bg=self.bg_base,
            fg=self.text_muted
        )
        subtitle_label.pack(anchor="w", pady=(2, 0))

        # Status & Control Card
        card = tk.Frame(self.root, bg=self.bg_card, bd=0, relief="flat", highlightthickness=1, highlightbackground=self.border)
        card.pack(fill="x", padx=20, pady=10)

        # Status indicator row inside card
        status_row = tk.Frame(card, bg=self.bg_card)
        status_row.pack(fill="x", padx=16, pady=(14, 8))

        status_title = tk.Label(
            status_row,
            text="Service status",
            font=(self.ui_font, 10, "bold"),
            bg=self.bg_card,
            fg=self.text_main
        )
        status_title.pack(side="left")

        self.status_dot = tk.Label(
            status_row,
            text="●",
            font=(self.ui_font, 12),
            bg=self.bg_card,
            fg=self.danger
        )
        self.status_dot.pack(side="left", padx=(10, 4))

        self.status_text = tk.Label(
            status_row,
            text="Offline",
            font=(self.ui_font, 10),
            bg=self.bg_card,
            fg=self.text_muted
        )
        self.status_text.pack(side="left")

        # Launch target selector row
        mode_row = tk.Frame(card, bg=self.bg_card)
        mode_row.pack(fill="x", padx=16, pady=(4, 12))

        mode_lbl = tk.Label(
            mode_row,
            text="Services to launch",
            font=(self.ui_font, 9, "bold"),
            bg=self.bg_card,
            fg=self.text_muted
        )
        mode_lbl.pack(side="left", padx=(0, 10))

        self.target_var = tk.StringVar(value="both")
        self.target_var.trace_add("write", lambda *args: self.check_server_status())

        rb_both = tk.Radiobutton(
            mode_row,
            text="Both services",
            variable=self.target_var,
            value="both",
            bg=self.bg_card,
            fg=self.text_main,
            selectcolor=self.bg_base,
            activebackground=self.bg_card,
            activeforeground=self.brand,
            font=(self.ui_font, 9)
        )
        rb_both.pack(side="left", padx=(0, 10))

        rb_vite = tk.Radiobutton(
            mode_row,
            text="Web app",
            variable=self.target_var,
            value="vite",
            bg=self.bg_card,
            fg=self.text_main,
            selectcolor=self.bg_base,
            activebackground=self.bg_card,
            activeforeground=self.brand,
            font=(self.ui_font, 9)
        )
        rb_vite.pack(side="left", padx=(0, 10))

        rb_mgr = tk.Radiobutton(
            mode_row,
            text="Service manager",
            variable=self.target_var,
            value="manager",
            bg=self.bg_card,
            fg=self.text_main,
            selectcolor=self.bg_base,
            activebackground=self.bg_card,
            activeforeground=self.brand,
            font=(self.ui_font, 9)
        )
        rb_mgr.pack(side="left", padx=(0, 10))

        # Auto-start toggle on open (disabled by default so localhost does not launch immediately)
        self.autostart_var = tk.BooleanVar(value=False)
        cb_autostart = tk.Checkbutton(
            mode_row,
            text="Start selected services on launch",
            variable=self.autostart_var,
            bg=self.bg_card,
            fg=self.text_muted,
            selectcolor=self.bg_base,
            activebackground=self.bg_card,
            activeforeground=self.text_main,
            font=(self.ui_font, 8)
        )
        cb_autostart.pack(side="right")

        # Action Buttons row
        btn_row = tk.Frame(card, bg=self.bg_card)
        btn_row.pack(fill="x", padx=16, pady=(0, 16))

        self.btn_start = tk.Button(
            btn_row,
            text="Start selected",
            command=self.start_server,
            font=(self.ui_font, 9, "bold"),
            bg=self.brand,
            fg="#ffffff",
            activebackground="#1B478D",
            activeforeground="#ffffff",
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2"
        )
        self.btn_start.pack(side="left", padx=(0, 8))

        self.btn_stop = tk.Button(
            btn_row,
            text="Stop services",
            command=self.stop_server,
            font=(self.ui_font, 9),
            bg="#E8ECF2",
            fg=self.text_muted,
            activebackground="#D7DEE8",
            activeforeground="#ffffff",
            relief="flat",
            padx=14,
            pady=6,
            state="disabled",
            cursor="hand2"
        )
        self.btn_stop.pack(side="left", padx=(0, 12))

        # Open Browser Buttons
        self.btn_open_app = tk.Button(
            btn_row,
            text="Open application",
            command=lambda: self.open_browser(f"http://localhost:{load_saved_app_port()}"),
            font=(self.ui_font, 9, "bold"),
            bg="#17835D",
            fg="#ffffff",
            activebackground="#116B4B",
            activeforeground="#ffffff",
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2"
        )
        self.btn_open_app.pack(side="left", padx=(0, 8))

        self.btn_open_mgr = tk.Button(
            btn_row,
            text="Open manager",
            command=lambda: self.open_browser(MANAGER_URL),
            font=(self.ui_font, 9),
            bg="#FFFFFF",
            fg=self.text_main,
            activebackground="#E8ECF2",
            activeforeground="#ffffff",
            bd=0,
            highlightthickness=1,
            highlightbackground=self.border,
            relief="flat",
            padx=12,
            pady=5,
            cursor="hand2"
        )
        self.btn_open_mgr.pack(side="left")

        # Terminal / Output Card
        output_header = tk.Frame(self.root, bg=self.bg_base)
        output_header.pack(fill="x", padx=20, pady=(10, 4))

        log_title = tk.Label(
            output_header,
            text="Service logs",
            font=(self.ui_font, 9, "bold"),
            bg=self.bg_base,
            fg=self.text_muted
        )
        log_title.pack(side="left")

        clear_btn = tk.Button(
            output_header,
            text="Clear",
            command=self.clear_logs,
            font=(self.ui_font, 8),
            bg=self.bg_base,
            fg=self.text_muted,
            activebackground=self.bg_card,
            activeforeground=self.text_main,
            relief="flat",
            cursor="hand2"
        )
        clear_btn.pack(side="right")

        # Console Text Box
        self.console = ScrolledText(
            self.root,
            bg=self.bg_terminal,
            fg="#e2e8f0",
            insertbackground="#e2e8f0",
            font=("Consolas" if sys.platform.startswith("win") else "TkFixedFont", 9),
            bd=1,
            relief="solid",
            padx=8,
            pady=8
        )
        self.console.pack(fill="both", expand=True, padx=20, pady=(0, 16))
        self.append_log("Ready. Choose services to launch.\n")

    def _safe_after(self, ms: int, func, *args):
        self.ui_queue.put((ms, func, args))

    def _drain_ui_queue(self):
        while True:
            try:
                delay, func, args = self.ui_queue.get_nowait()
            except queue.Empty:
                break
            try:
                if delay:
                    self.root.after(delay, func, *args)
                else:
                    func(*args)
            except tk.TclError:
                return
        try:
            self.ui_queue_timer = self.root.after(50, self._drain_ui_queue)
        except tk.TclError:
            pass

    def _maybe_autostart(self):
        """Automatically trigger server start if enabled in GUI or Server Manager config."""
        if self.autostart_var.get():
            self.append_log("Auto-start enabled: checking selected services...\n")
            self.start_server()
            return
        if load_saved_app_config().get("autoStartWebApp"):
            app_port = load_saved_app_port()
            if "vite" not in self.processes and not is_port_open(app_port):
                self.append_log(f"Auto-start web app enabled in Service Manager config: starting on localhost:{app_port}...\n")
                self._start_vite_on_port(app_port)
                self.btn_stop.config(state="normal", bg=self.danger, fg="#ffffff")

    def append_log(self, text: str):
        try:
            self.console.insert(tk.END, text)
            self.console.see(tk.END)
        except Exception:
            pass

    def clear_logs(self):
        try:
            self.console.delete("1.0", tk.END)
        except Exception:
            pass

    def open_browser(self, url: str):
        self.append_log(f"Opening browser at: {url}\n")
        webbrowser.open(url)

    def _start_vite_on_port(self, app_port: int):
        cmd = ["npm", "run", "dev"] if app_port == 5173 else ["npm", "run", "dev", "--", "--port", str(app_port)]
        self.running_vite_port = app_port
        self._start_target(
            "vite",
            cmd,
            PROJECT_DIR,
            f"Vite Dev Server (localhost:{app_port})"
        )

    def start_server(self):
        target = self.target_var.get()
        started_any = False
        app_port = load_saved_app_port()

        if target in ("both", "vite"):
            if "vite" not in self.processes and not is_port_open(app_port):
                self._start_vite_on_port(app_port)
                started_any = True
            elif is_port_open(app_port):
                self.append_log(f"Notice: Vite is already running on localhost:{app_port}.\n")

        if target in ("both", "manager"):
            if "manager" not in self.processes and not is_port_open(9000):
                self._start_target(
                    "manager",
                    ["node", "server.js"],
                    os.path.join(PROJECT_DIR, "server-manager"),
                    "Server Manager (localhost:9000)"
                )
                started_any = True
            elif is_port_open(9000):
                self.append_log("Notice: Server Manager is already running on localhost:9000.\n")

        if started_any or self.processes:
            self.btn_stop.config(state="normal", bg=self.danger, fg="#ffffff")

    def _start_target(self, key: str, cmd: list, cwd: str, target_name: str):
        self.append_log(f"\n--- Starting {target_name} ---\n")
        try:
            env = os.environ.copy()
            if key == "vite":
                env["VITE_APP_TITLE"] = load_saved_app_title()
            kwargs = {
                "cwd": cwd,
                "env": env,
                "stdout": subprocess.PIPE,
                "stderr": subprocess.STDOUT,
                "text": True,
                "shell": sys.platform.startswith("win"),
                "bufsize": 1,
            }
            if not sys.platform.startswith("win"):
                kwargs["start_new_session"] = True
            proc = subprocess.Popen(cmd, **kwargs)
            self.processes[key] = proc
            threading.Thread(target=self._stream_process, args=(key, proc, target_name), daemon=True).start()
        except Exception as exc:
            self.append_log(f"\nError starting {target_name}: {exc}\n")

    def _stream_process(self, key: str, proc: subprocess.Popen, target_name: str):
        try:
            prefix = "[Vite] " if key == "vite" else "[Manager] "
            for line in iter(proc.stdout.readline, ''):
                if line:
                    self._safe_after(0, self.append_log, f"{prefix}{line}")

            proc.stdout.close()
            ret_code = proc.wait()
            self._safe_after(0, self._on_process_exit, key, target_name, ret_code)
        except Exception as e:
            self._safe_after(0, self.append_log, f"\nError reading {target_name} output: {e}\n")
            self._safe_after(0, self._on_process_exit, key, target_name, -1)

    def _on_process_exit(self, key: str, target_name: str, return_code: int):
        self.append_log(f"\n--- {target_name} stopped (exit code: {return_code}) ---\n")
        self.processes.pop(key, None)
        if key == "vite":
            self.running_vite_port = None
        if not self.processes:
            self.btn_start.config(state="normal", bg=self.brand)
            self.btn_stop.config(state="disabled", bg="#E8ECF2", fg=self.text_muted)

    def stop_server(self):
        if not self.processes:
            self.append_log("No services started by this window to stop.\n")
            return
        self.append_log("\nStopping servers...\n")
        active = list(self.processes.items())
        self.processes.clear()
        self.running_vite_port = None

        def kill_task():
            for key, proc in active:
                try:
                    terminate_process_tree(proc)
                except Exception as e:
                    self._safe_after(0, self.append_log, f"Error stopping {key}: {e}\n")

            self._safe_after(100, self.append_log, "Servers stopped.\n")
            self._safe_after(150, self.check_server_status)

        threading.Thread(target=kill_task, daemon=True).start()

    def check_server_status(self):
        """Periodically check if localhost:5173 or localhost:9000 is active and synchronize UI."""
        # Clean up any dead processes from self.processes
        for key in list(self.processes.keys()):
            proc = self.processes[key]
            if proc.poll() is not None:
                self.processes.pop(key, None)
                if key == "vite":
                    self.running_vite_port = None

        app_port = load_saved_app_port()

        # If GUI started Vite on an old port and config.json changed appPort, stop old port & restart on new port
        if (
            "vite" in self.processes
            and self.running_vite_port is not None
            and self.running_vite_port != app_port
            and not self._vite_restarting
        ):
            self._vite_restarting = True
            old_port = self.running_vite_port
            old_proc = self.processes.pop("vite")
            self.append_log(f"\nPort changed ({old_port} -> {app_port}): closing port {old_port} and restarting Vite...\n")

            def restart_vite_task():
                try:
                    terminate_process_tree(old_proc)
                except Exception as exc:
                    self._safe_after(0, self.append_log, f"Error stopping old Vite port {old_port}: {exc}\n")

                def finish_restart():
                    self._vite_restarting = False
                    if not is_port_open(app_port):
                        self._start_vite_on_port(app_port)

                self._safe_after(150, finish_restart)

            threading.Thread(target=restart_vite_task, daemon=True).start()

        vite_live = is_port_open(app_port)
        manager_live = is_port_open(9000)
        target = self.target_var.get()

        # Update status text and dot based on selected target and actual port states
        if target == "vite":
            if vite_live:
                self.status_dot.config(fg=self.success)
                self.status_text.config(
                    text=f"Online — Web app on localhost:{app_port}",
                    fg=self.success
                )
            else:
                self.status_dot.config(fg=self.danger)
                self.status_text.config(
                    text="Offline — Web app stopped",
                    fg=self.text_muted
                )
        elif target == "manager":
            if manager_live:
                self.status_dot.config(fg=self.success)
                self.status_text.config(
                    text="Online — Manager on localhost:9000",
                    fg=self.success
                )
            else:
                self.status_dot.config(fg=self.danger)
                self.status_text.config(
                    text="Offline — Manager stopped",
                    fg=self.text_muted
                )
        else:  # "both"
            if vite_live and manager_live:
                self.status_dot.config(fg=self.success)
                self.status_text.config(
                    text="Online — Both services are running",
                    fg=self.success
                )
            elif vite_live:
                self.status_dot.config(fg=self.success)
                self.status_text.config(
                    text="Partially online — Web app running; manager stopped",
                    fg=self.success
                )
            elif manager_live:
                self.status_dot.config(fg=self.warning)
                self.status_text.config(
                    text="Partially online — Manager running; web app stopped",
                    fg=self.warning
                )
            else:
                self.status_dot.config(fg=self.danger)
                self.status_text.config(
                    text="Offline — Both services stopped",
                    fg=self.text_muted
                )

        # Synchronize action buttons
        if vite_live:
            self.btn_open_app.config(state="normal", bg=self.success)
        else:
            self.btn_open_app.config(state="disabled", bg="#D7DEE8")

        if manager_live:
            self.btn_open_mgr.config(state="normal", bg="#FFFFFF")
        else:
            self.btn_open_mgr.config(state="disabled", bg="#E8ECF2")

        # Synchronize Start / Stop controls
        has_running = bool(self.processes)
        if has_running:
            self.btn_stop.config(state="normal", bg=self.danger, fg="#ffffff")
        else:
            self.btn_stop.config(state="disabled", bg="#E8ECF2", fg=self.text_muted)

        # If selected target is already fully live, disable start button to avoid duplicates
        target_fully_live = (
            (target == "both" and vite_live and manager_live) or
            (target == "vite" and vite_live) or
            (target == "manager" and manager_live)
        )
        if target_fully_live:
            self.btn_start.config(state="disabled", bg="#E8ECF2", fg=self.text_muted)
        else:
            self.btn_start.config(state="normal", bg=self.brand, fg="#ffffff")

        # Schedule next check in 1000ms
        if self.poll_timer:
            self.root.after_cancel(self.poll_timer)
        self.poll_timer = self.root.after(1000, self.check_server_status)

    def on_close(self):
        if self.poll_timer:
            self.root.after_cancel(self.poll_timer)

        if getattr(self, "ui_queue_timer", None):
            try:
                self.root.after_cancel(self.ui_queue_timer)
            except tk.TclError:
                pass
        for proc in list(self.processes.values()):
            try:
                terminate_process_tree(proc)
            except Exception:
                pass
        self.root.destroy()


def main():
    root = tk.Tk()
    _app = ServerManagerGUI(root)
    root.mainloop()


if __name__ == "__main__":
    main()
