// src/components/common/InputField.tsx
import React from 'react';
import '../../styles/components/InputField.css';

interface InputFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onSubmit: () => void;
  loading?: boolean;
}

const InputField: React.FC<InputFieldProps> = ({
  value,
  onChange,
  placeholder = "Type your message...",
  disabled = false,
  onSubmit,
  loading = false
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.trim() && !disabled) {
      onSubmit();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="input-field-form">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="input-field"
      />
      <button 
        type="submit" 
        disabled={disabled || !value.trim() || loading}
        className="submit-button"
      >
        {loading ? 'Thinking...' : 'Send'}
      </button>
    </form>
  );
};

export default InputField;