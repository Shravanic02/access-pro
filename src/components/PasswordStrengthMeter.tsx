import { Check, Circle } from 'lucide-react';

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const rules = [
    { label: 'At least 10 characters', met: password.length >= 10 },
    { label: 'One uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { label: 'One lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { label: 'One number (0-9)', met: /[0-9]/.test(password) },
    { label: 'One special symbol (!@#$...)', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const metCount = rules.filter((r) => r.met).length;

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-2">
        <span>Password strength</span>
        <span className="font-mono tabular-nums">{metCount}/5</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5 mb-2.5">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              idx < metCount
                ? metCount <= 2
                  ? 'bg-red-500'
                  : metCount <= 4
                    ? 'bg-amber-500'
                    : 'bg-emerald-600'
                : 'bg-slate-200'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-1.5 ${rule.met ? 'text-emerald-700' : 'text-slate-500'}`}
          >
            {rule.met ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 text-slate-300" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
