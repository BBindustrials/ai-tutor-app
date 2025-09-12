// src/components/common/InputField.tsx
import React, { useRef, useState } from 'react';
import '../../styles/components/InputField.css';

interface AttachedFile {
  file: File;
  id: string;
  type: 'image' | 'document';
  extractedText?: string;
}

interface InputFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onSubmit: (attachedFiles?: AttachedFile[]) => void;
  loading?: boolean;
  onFileProcess?: (files: AttachedFile[]) => void;
}

const InputField: React.FC<InputFieldProps> = ({
  value,
  onChange,
  placeholder = "Type your message...",
  disabled = false,
  onSubmit,
  loading = false,
  onFileProcess
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);

  // Function to extract text from images using OCR (Tesseract.js)
  const extractTextFromImage = async (file: File): Promise<string> => {
    try {
      // In a real implementation, you'd use Tesseract.js or similar
      // For now, returning a placeholder
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async () => {
          // Simulated OCR processing
          setTimeout(() => {
            resolve(`[Extracted text from ${file.name}]`);
          }, 1000);
        };
        reader.readAsDataURL(file);
      });
    } catch (error) {
      console.error('Error extracting text from image:', error);
      return '';
    }
  };

  // Function to read text from various file types
  const extractTextFromDocument = async (file: File): Promise<string> => {
    const fileType = file.type;
    
    try {
      if (fileType === 'text/plain') {
        return await file.text();
      } else if (fileType === 'application/json') {
        const text = await file.text();
        return JSON.stringify(JSON.parse(text), null, 2);
      } else if (fileType.includes('text/')) {
        return await file.text();
      }
      
      // For other file types, you might want to use libraries like:
      // - mammoth for .docx files
      // - pdf-parse for PDF files
      // - xlsx for Excel files
      
      return `[Content from ${file.name} - ${fileType}]`;
    } catch (error) {
      console.error('Error reading document:', error);
      return `[Error reading ${file.name}]`;
    }
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    setProcessingFiles(true);
    const newAttachedFiles: AttachedFile[] = [];

    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const attachedFile: AttachedFile = {
        file,
        id: `${Date.now()}-${Math.random()}`,
        type: isImage ? 'image' : 'document'
      };

      try {
        if (isImage) {
          attachedFile.extractedText = await extractTextFromImage(file);
        } else {
          attachedFile.extractedText = await extractTextFromDocument(file);
        }
      } catch (error) {
        console.error(`Error processing ${file.name}:`, error);
        attachedFile.extractedText = `[Error processing ${file.name}]`;
      }

      newAttachedFiles.push(attachedFile);
    }

    setAttachedFiles(prev => [...prev, ...newAttachedFiles]);
    setProcessingFiles(false);
    
    // Clear the input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    // Notify parent component
    if (onFileProcess) {
      onFileProcess([...attachedFiles, ...newAttachedFiles]);
    }
  };

  const removeAttachedFile = (id: string) => {
    setAttachedFiles(prev => prev.filter(file => file.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((value.trim() || attachedFiles.length > 0) && !disabled) {
      onSubmit(attachedFiles.length > 0 ? attachedFiles : undefined);
      setAttachedFiles([]); // Clear attachments after sending
    }
  };

  const handleAttachmentClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="input-field-container">
      {/* Attached files preview */}
      {attachedFiles.length > 0 && (
        <div className="attached-files">
          {attachedFiles.map((attachedFile) => (
            <div key={attachedFile.id} className="attached-file">
              <span className="file-info">
                {attachedFile.type === 'image' ? '🖼️' : '📄'} 
                {attachedFile.file.name}
                {attachedFile.extractedText && (
                  <span className="extracted-text-preview">
                    ({attachedFile.extractedText.substring(0, 50)}...)
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => removeAttachedFile(attachedFile.id)}
                className="remove-file-button"
                title="Remove file"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="input-field-form">
        <div className="input-container">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            className="input-field"
          />
          
          <button
            type="button"
            onClick={handleAttachmentClick}
            disabled={disabled || processingFiles}
            className="attachment-button"
            title="Attach file"
          >
            {processingFiles ? '⏳' : '📎'}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          multiple
          accept="image/*,.txt,.json,.csv,.md,.doc,.docx,.pdf"
          style={{ display: 'none' }}
        />

        <button 
          type="submit" 
          disabled={disabled || (!value.trim() && attachedFiles.length === 0) || loading}
          className="submit-button"
        >
          {loading ? 'Thinking...' : 'Send'}
        </button>
      </form>
    </div>
  );
};

export default InputField;