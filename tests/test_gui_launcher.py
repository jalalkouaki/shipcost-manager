import subprocess
import sys
import unittest
from unittest.mock import patch

import gui_launcher


class LauncherProcessTests(unittest.TestCase):
    def test_port_probe_reports_a_local_listener(self):
        with patch("gui_launcher.socket.create_connection") as connect:
            connect.return_value.__enter__.return_value = object()
            self.assertTrue(gui_launcher.is_port_open(5173))
            self.assertEqual(connect.call_args_list[0].args[0], ("127.0.0.1", 5173))

    def test_terminates_only_the_tracked_process_group(self):
        process = subprocess.Popen(
            [sys.executable, "-c", "import time; time.sleep(60)"],
            start_new_session=True,
        )
        gui_launcher.terminate_process_tree(process)
        self.assertIsNotNone(process.poll())


if __name__ == "__main__":
    unittest.main()
