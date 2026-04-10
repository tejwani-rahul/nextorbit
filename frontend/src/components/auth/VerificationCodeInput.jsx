import { useState, useEffect, useRef } from 'react';

export default function VerificationCodeInput({ length = 6, value, onChange, disabled }) {
  const [codes, setCodes] = useState(() =>
    typeof value === 'string' && value.length
      ? value.padEnd(length).slice(0, length).split('')
      : Array(length).fill('')
  );
  const inputs = useRef([]);

  useEffect(() => {
    if (typeof value !== 'string') return;
    const nextCodes = value.padEnd(length).slice(0, length).split('');
    setCodes((prev) =>
      prev.join('') === nextCodes.join('') ? prev : nextCodes
    );
  }, [value, length]);

  const handleChange = (e, i) => {
    // Keep only digits (numeric only) and handle multi-character paste safely
    const raw = e.target.value || '';
    const val = raw.replace(/\D/g, '');

    const newCodes = [...codes];

    // If input is cleared, update the current cell to empty and propagate the change
    if (!val) {
      newCodes[i] = '';
      setCodes(newCodes);
      onChange(newCodes.join(''));
      return;
    }

    // If only one digit, just set it in the current position
    if (val.length === 1) {
      newCodes[i] = val;
    } else {
      // Distribute pasted digits across this and subsequent inputs
      for (let offset = 0; offset < val.length && i + offset < length; offset++) {
        newCodes[i + offset] = val[offset];
      }
    }

    setCodes(newCodes);
    onChange(newCodes.join(''));

    // Move focus to the next appropriate input
    const nextIndex = Math.min(i + val.length, length - 1);
    if (nextIndex !== i && inputs.current[nextIndex]) {
      inputs.current[nextIndex].focus();
    } else if (i < length - 1 && inputs.current[i + 1]) {
      inputs.current[i + 1].focus();
    }
  };

  const handleKeyDown = (e, i) => {
    if (e.key === 'Backspace' && !codes[i] && i > 0) {
      inputs.current[i - 1].focus();
    }
  };

  return (
    <div className="flex gap-2 justify-center py-2">
      {codes.map((code, i) => (
        <input
          key={i}
          ref={(el) => (inputs.current[i] = el)}
          value={code}
          onChange={(e) => handleChange(e, i)}
          onKeyDown={(e) => handleKeyDown(e, i)}
          type="text"
          disabled={disabled}
          className="w-12 h-12 text-center text-lg rounded-md border border-gray-300 focus:border-blue-400 focus:ring-1 focus:ring-blue-300 outline-none"
        />
      ))}
    </div>
  );
}
