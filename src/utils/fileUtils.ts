// src/utils/fileUtils.ts

export interface ProcessedFile {
  file: File;
  id: string;
  type: 'image' | 'document';
  extractedText: string;
  processingStatus: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
}

// Install these packages for full functionality:
// npm install tesseract.js mammoth pdfjs-dist xlsx

/**
 * Extract text from images using Tesseract.js OCR
 */
export const extractTextFromImage = async (file: File): Promise<string> => {
  try {
    // Uncomment this when you install tesseract.js
    /*
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(file);
    await worker.terminate();
    return text.trim();
    */
    
    // Fallback implementation for demonstration
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        // Simulate OCR processing time
        setTimeout(() => {
          resolve(`[OCR Text extracted from ${file.name}]\nThis is simulated text extraction. Install tesseract.js for real OCR functionality.`);
        }, 2000);
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  } catch (error) {
    console.error('Error extracting text from image:', error);
    throw new Error(`Failed to extract text from image: ${error}`);
  }
};

/**
 * Extract text from PDF files
 */
export const extractTextFromPDF = async (file: File): Promise<string> => {
  try {
    // Uncomment this when you install pdfjs-dist
    /*
    const pdfjsLib = await import('pdfjs-dist/build/pdf');
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');
      fullText += pageText + '\n\n';
    }
    
    return fullText.trim();
    */
    
    // Fallback implementation
    return `[PDF Content from ${file.name}]\nThis is simulated PDF text extraction. Install pdfjs-dist for real PDF processing.`;
  } catch (error) {
    console.error('Error extracting text from PDF:', error);
    throw new Error(`Failed to extract text from PDF: ${error}`);
  }
};

/**
 * Extract text from Word documents (.docx)
 */
export const extractTextFromWord = async (file: File): Promise<string> => {
  try {
    // Uncomment this when you install mammoth
    /*
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
    */
    
    // Fallback implementation
    return `[Word Document Content from ${file.name}]\nThis is simulated Word document text extraction. Install mammoth for real .docx processing.`;
  } catch (error) {
    console.error('Error extracting text from Word document:', error);
    throw new Error(`Failed to extract text from Word document: ${error}`);
  }
};

/**
 * Extract text from Excel files (.xlsx, .xls)
 */
export const extractTextFromExcel = async (file: File): Promise<string> => {
  try {
    // Uncomment this when you install xlsx
    /*
    const XLSX = await import('xlsx');
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    
    let fullText = '';
    workbook.SheetNames.forEach((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      fullText += `Sheet: ${sheetName}\n${csv}\n\n`;
    });
    
    return fullText.trim();
    */
    
    // Fallback implementation
    return `[Excel Content from ${file.name}]\nThis is simulated Excel text extraction. Install xlsx for real spreadsheet processing.`;
  } catch (error) {
    console.error('Error extracting text from Excel:', error);
    throw new Error(`Failed to extract text from Excel: ${error}`);
  }
};

/**
 * Extract text from plain text files
 */
export const extractTextFromPlainText = async (file: File): Promise<string> => {
  try {
    return await file.text();
  } catch (error) {
    console.error('Error reading plain text file:', error);
    throw new Error(`Failed to read text file: ${error}`);
  }
};

/**
 * Extract text from JSON files
 */
export const extractTextFromJSON = async (file: File): Promise<string> => {
  try {
    const text = await file.text();
    const json = JSON.parse(text);
    return JSON.stringify(json, null, 2);
  } catch (error) {
    console.error('Error parsing JSON file:', error);
    throw new Error(`Failed to parse JSON file: ${error}`);
  }
};

/**
 * Main function to extract text from various file types
 */
export const extractTextFromFile = async (file: File): Promise<string> => {
  const fileType = file.type.toLowerCase();
  const fileName = file.name.toLowerCase();
  
  try {
    // Image files
    if (fileType.startsWith('image/')) {
      return await extractTextFromImage(file);
    }
    
    // PDF files
    if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
      return await extractTextFromPDF(file);
    }
    
    // Word documents
    if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || 
        fileName.endsWith('.docx')) {
      return await extractTextFromWord(file);
    }
    
    // Excel files
    if (fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        fileType === 'application/vnd.ms-excel' ||
        fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      return await extractTextFromExcel(file);
    }
    
    // JSON files
    if (fileType === 'application/json' || fileName.endsWith('.json')) {
      return await extractTextFromJSON(file);
    }
    
    // Plain text files
    if (fileType.startsWith('text/') || 
        fileName.endsWith('.txt') || 
        fileName.endsWith('.md') || 
        fileName.endsWith('.csv')) {
      return await extractTextFromPlainText(file);
    }
    
    // Fallback for unknown file types
    return `[File: ${file.name}]\nFile type: ${fileType}\nSize: ${(file.size / 1024).toFixed(2)} KB\n\nUnsupported file type for text extraction.`;
    
  } catch (error) {
    console.error(`Error processing file ${file.name}:`, error);
    throw error;
  }
};

/**
 * Validate file type and size
 */
export const validateFile = (file: File): { isValid: boolean; error?: string } => {
  const maxSize = 10 * 1024 * 1024; // 10MB
  const allowedTypes = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/json',
    'text/plain', 'text/csv', 'text/markdown'
  ];
  
  if (file.size > maxSize) {
    return { isValid: false, error: 'File size must be less than 10MB' };
  }
  
  const isAllowedType = allowedTypes.includes(file.type) || 
    file.name.match(/\.(txt|md|csv|json|pdf|docx|xlsx|xls|jpg|jpeg|png|gif|webp|bmp)$/i);
  
  if (!isAllowedType) {
    return { isValid: false, error: 'Unsupported file type' };
  }
  
  return { isValid: true };
};

/**
 * Process multiple files
 */
export const processFiles = async (
  files: File[], 
  onProgress?: (processed: number, total: number) => void
): Promise<ProcessedFile[]> => {
  const processedFiles: ProcessedFile[] = [];
  
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const validation = validateFile(file);
    
    const processedFile: ProcessedFile = {
      file,
      id: `${Date.now()}-${Math.random()}`,
      type: file.type.startsWith('image/') ? 'image' : 'document',
      extractedText: '',
      processingStatus: 'pending'
    };
    
    if (!validation.isValid) {
      processedFile.processingStatus = 'error';
      processedFile.error = validation.error;
      processedFiles.push(processedFile);
      continue;
    }
    
    try {
      processedFile.processingStatus = 'processing';
      processedFile.extractedText = await extractTextFromFile(file);
      processedFile.processingStatus = 'completed';
    } catch (error) {
      processedFile.processingStatus = 'error';
      processedFile.error = error instanceof Error ? error.message : 'Unknown error';
    }
    
    processedFiles.push(processedFile);
    
    if (onProgress) {
      onProgress(i + 1, files.length);
    }
  }
  
  return processedFiles;
};