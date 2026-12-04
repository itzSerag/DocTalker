import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}
export function FormField({
  label,
  hint,
  error,
  id,
  type = "text",
  ...props
}: Props) {
  const generated = useId();
  const fieldId = id || generated;
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return (
    <div className="form-field">
      <label htmlFor={fieldId}>
        {label}
        {props.required && <span aria-hidden="true"> *</span>}
      </label>
      <div className="field-control">
        <input
          {...props}
          id={fieldId}
          type={password && visible ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${fieldId}-help` : undefined}
        />
        {password && (
          <button
            type="button"
            className="password-toggle"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {(error || hint) && (
        <p
          id={`${fieldId}-help`}
          className={error ? "field-error" : "field-hint"}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}
