import React from 'react';
import { useScenario } from '../context/ScenarioContext';
import { findOptimalQ } from '../utils/calculations';
import { formatCurrency } from '../utils/format';
import { GitCompareArrows } from 'lucide-react';

export const ScenarioComparison: React.FC = () => {
  const { scenarios, settings, demandMultiplier } = useScenario();
  if (scenarios.length < 2) return null;
  const rows = scenarios.map(scenario => {
    const options = scenario.profiles.map(profile => ({ profile, result: findOptimalQ(profile, scenario.product, Math.round(scenario.product.annualDemand * demandMultiplier)) }));
    const best = options.reduce<(typeof options)[number] | null>((current, item) => !current || item.result.minTotalCost < current.result.minTotalCost ? item : current, null);
    return { scenario, best };
  });
  return <section className="mt-6 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
    <h3 className="flex items-center gap-2 text-sm font-bold"><GitCompareArrows size={16} /> Scenario comparison</h3>
    <p className="text-xs text-slate-500 mt-1">Best freight profile and annual landed cost for each saved scenario.</p>
    <div className="overflow-x-auto mt-3"><table className="w-full text-xs"><thead><tr className="text-left text-slate-500"><th className="p-2">Scenario</th><th className="p-2">Best profile</th><th className="p-2 text-right">Order quantity</th><th className="p-2 text-right">Annual cost</th></tr></thead><tbody>{rows.map(({ scenario, best }) => <tr key={scenario.id} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2 font-semibold">{scenario.name}</td><td className="p-2">{best?.profile.name || 'No profile'}</td><td className="p-2 text-right">{best?.result.optimalQ.toLocaleString() ?? '—'}</td><td className="p-2 text-right font-bold">{best ? formatCurrency(best.result.minTotalCost, settings.currency) : '—'}</td></tr>)}</tbody></table></div>
  </section>;
};
