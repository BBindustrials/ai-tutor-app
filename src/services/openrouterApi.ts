// src/services/openrouterApi.ts
import { UserProfile } from '../types';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Add retry logic with exponential backoff
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper to chunk course outline into manageable sections
const chunkCourseOutline = (outline: string, maxChunkSize: number = 4000): string[] => {
  const chunks: string[] = [];
  // FIXED: Removed unnecessary escape characters from regex
  const topics = outline.split(/\n(?=\d+\.|[-•])/); // Split by numbered/bulleted topics
  
  let currentChunk = '';
  for (const topic of topics) {
    if ((currentChunk + topic).length > maxChunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = topic;
    } else {
      currentChunk += (currentChunk ? '\n' : '') + topic;
    }
  }
  if (currentChunk) chunks.push(currentChunk);
  
  return chunks;
};

// Generate questions from a specific chunk of the course outline
const generateQuestionsFromChunk = async (
  chunk: string,
  chunkIndex: number,
  totalChunks: number,
  questionsPerChunk: number,
  profile: UserProfile,
  examConfig: any,
  retryCount = 0
): Promise<any[]> => {
  const apiKey = process.env.REACT_APP_OPENROUTER_API_KEY;
  
  const prompt = `You are generating questions from PART ${chunkIndex + 1} of ${totalChunks} of a course outline.

COURSE OUTLINE SECTION (${chunkIndex + 1}/${totalChunks}):
${chunk}

EXAM CONFIGURATION:
- Exam Type: ${examConfig.examType || 'Theory'}
- Difficulty: ${examConfig.difficulty || 'Mixed'}
- Number of questions to generate from THIS section: ${questionsPerChunk}
- Total questions across all sections: ${examConfig.questionCount}

YOUR TASK:
Generate ${questionsPerChunk} UNIQUE theory/essay questions based ONLY on the course outline section above.

CRITICAL REQUIREMENTS:
1. Questions MUST be DIFFERENT from what you generated in other sections
2. Be CREATIVE - vary question styles (explain, compare, analyze, evaluate, apply)
3. Cover different depths: surface understanding, application, analysis, evaluation
4. Include realistic exam scenarios that test critical thinking
5. Each question should have clear marking criteria

Return ONLY valid JSON in this format:
{
  "questions": [
    {
      "id": "q${chunkIndex + 1}_1",
      "text": "The question text",
      "marks": 10,
      "difficulty": "Easy/Medium/Hard",
      "topic": "Specific topic from outline",
      "bloom_taxonomy": "Remember/Understand/Apply/Analyze/Evaluate/Create",
      "marking_criteria": "What the examiner looks for (2-3 bullet points)"
    }
  ]
}

Do not include any other text outside the JSON.`;

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': window.location.origin,
        'X-Title': 'AI Tutor App'
      },
      body: JSON.stringify({
        model: 'x-ai/grok-4.1-fast', // Updated to Grok 4.1 Fast
        messages: [
          {
            role: 'system',
            content: `You are an expert exam setter for ${profile.level} ${profile.courseOfStudy || 'students'}.
                      
CRITICAL INSTRUCTIONS FOR CREATIVITY & VARIETY:
1. NEVER generate the same questions twice - vary the approach each time
2. Use different Bloom's Taxonomy levels across questions
3. Mix question types: definition, explanation, comparison, application, analysis, evaluation
4. Include scenario-based questions when appropriate
5. Create questions that test deep understanding, not just memorization
6. Make questions slightly different from standard past questions

Your responses must be accurate, challenging, and pedagogically sound.
Always return ONLY valid JSON.`
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.85, // Higher temperature for more creativity and variation
        max_tokens: 16000, // Large context for long course outlines
        stream: false
      })
    });

    if (!response.ok) {
      if (response.status === 429 && retryCount < 3) {
        const waitTime = Math.pow(2, retryCount) * 1000;
        await sleep(waitTime);
        return generateQuestionsFromChunk(chunk, chunkIndex, totalChunks, questionsPerChunk, profile, examConfig, retryCount + 1);
      }
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    
    // Clean and parse JSON
    let cleanContent = content;
    if (content.includes('```json')) {
      cleanContent = content.split('```json')[1].split('```')[0];
    } else if (content.includes('```')) {
      cleanContent = content.split('```')[1].split('```')[0];
    }
    
    const parsed = JSON.parse(cleanContent);
    return parsed.questions || [];
    
  } catch (error) {
    console.error(`Error generating questions from chunk ${chunkIndex + 1}:`, error);
    if (retryCount < 2) {
      await sleep(2000);
      return generateQuestionsFromChunk(chunk, chunkIndex, totalChunks, questionsPerChunk, profile, examConfig, retryCount + 1);
    }
    return [];
  }
};

// MAIN EXPORT - Updated for distributed generation with Grok
export const callOpenRouterApi = async (
  prompt: string, 
  profile: UserProfile, 
  systemMessage?: string,
  retryCount = 0
): Promise<string> => {
  const apiKey = process.env.REACT_APP_OPENROUTER_API_KEY;
  
  if (!apiKey) {
    throw new Error('OpenRouter API key is not configured. Please check your environment variables.');
  }

  const messages = [];
  
  // Enhanced system message for theory exam generation with creativity
  if (systemMessage) {
    messages.push({
      role: 'system' as const,
      content: systemMessage
    });
  } else {
    messages.push({
      role: 'system' as const,
      content: `You are an AI tutor helping a ${profile.level} student from ${profile.country}, ${profile.state}.
                Please format your responses using Markdown for better readability with headings, bullet points, 
                code blocks, LaTeX for math, and other formatting elements. Maintain a natural, professional tone.
                
                For THEORY EXAM GENERATION:
                1. Create questions that test different cognitive levels (Bloom's Taxonomy)
                2. Ensure questions are unique and not repetitive
                3. Use varied question stems: "Explain...", "Compare...", "Analyze...", "Evaluate...", "Apply..."
                4. Include realistic scenarios that Nigerian students would encounter
                5. Provide clear marking criteria for each question
                6. Questions should be challenging but fair for ${profile.level} level`
    });
  }
  
  messages.push({
    role: 'user' as const,
    content: prompt
  });

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': window.location.origin,
        'X-Title': 'AI Tutor App'
      },
      body: JSON.stringify({
        model: 'x-ai/grok-4.1-fast', // Updated to Grok 4.1 Fast
        messages,
        temperature: 0.85, // Higher temperature for more creative, varied responses
        max_tokens: 16000, // Increased for longer responses
        stream: false
      })
    });

    if (response.status === 401) {
      throw new Error('Invalid API key. Please check your OpenRouter API key configuration.');
    }
    
    if (response.status === 429) {
      if (retryCount < 3) {
        const waitTime = Math.pow(2, retryCount) * 1000;
        console.log(`Rate limit hit. Retrying in ${waitTime/1000} seconds... (attempt ${retryCount + 1}/3)`);
        await sleep(waitTime);
        return callOpenRouterApi(prompt, profile, systemMessage, retryCount + 1);
      }
      throw new Error('Rate limit exceeded. Please wait a moment and try again.');
    }
    
    if (response.status === 503 || response.status === 504) {
      if (retryCount < 3) {
        const waitTime = Math.pow(2, retryCount) * 1000;
        console.log(`Service temporarily unavailable. Retrying in ${waitTime/1000} seconds... (attempt ${retryCount + 1}/3)`);
        await sleep(waitTime);
        return callOpenRouterApi(prompt, profile, systemMessage, retryCount + 1);
      }
    }
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenRouter API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    
    if (data.choices && data.choices.length > 0 && data.choices[0].message) {
      const rawResponse = data.choices[0].message.content;
      return rawResponse;
    } else {
      console.error('Invalid response format from OpenRouter:', data);
      throw new Error('Invalid response format from AI service');
    }
  } catch (error) {
    console.error('OpenRouter API call failed:', error);
    throw error;
  }
};

// DISTRIBUTED GENERATION - Handles long course outlines by chunking
export const generateTheoryExamDistributed = async (
  examConfig: {
    courseOutline: string;
    questionCount: number;
    examType: string;
    difficulty: string;
    duration?: number;
  },
  profile: UserProfile
): Promise<any[]> => {
  console.log('Starting distributed theory exam generation...');
  console.log(`Course outline length: ${examConfig.courseOutline.length} characters`);
  
  // Step 1: Chunk the course outline into manageable sections
  const chunks = chunkCourseOutline(examConfig.courseOutline, 3500);
  console.log(`Split course outline into ${chunks.length} chunks`);
  
  // Step 2: Distribute questions across chunks
  const questionsPerChunk = Math.ceil(examConfig.questionCount / chunks.length);
  const allQuestions: any[] = [];
  
  // Step 3: Generate questions from each chunk in parallel (with concurrency limit)
  const concurrencyLimit = 3; // Process 3 chunks at a time to avoid rate limits
  const chunksToProcess = [...chunks];
  
  while (chunksToProcess.length > 0) {
    const batch = chunksToProcess.splice(0, concurrencyLimit);
    const batchPromises = batch.map((chunk, idx) => {
      const chunkIndex = chunks.length - chunksToProcess.length - batch.length + idx;
      const isLastChunk = chunkIndex === chunks.length - 1;
      const questionsForThisChunk = isLastChunk 
        ? examConfig.questionCount - allQuestions.length 
        : questionsPerChunk;
      
      return generateQuestionsFromChunk(
        chunk,
        chunkIndex,
        chunks.length,
        Math.max(1, questionsForThisChunk),
        profile,
        examConfig
      );
    });
    
    const batchResults = await Promise.all(batchPromises);
    for (const result of batchResults) {
      allQuestions.push(...result);
    }
    
    console.log(`Generated ${allQuestions.length}/${examConfig.questionCount} questions so far`);
    
    // Small delay between batches
    if (chunksToProcess.length > 0) {
      await sleep(1500);
    }
  }
  
  // Step 4: Trim or pad to exact question count
  let finalQuestions = allQuestions.slice(0, examConfig.questionCount);
  
  // If we have fewer questions than needed, supplement with mixed topics
  if (finalQuestions.length < examConfig.questionCount) {
    console.log(`Only generated ${finalQuestions.length}/${examConfig.questionCount} questions. Supplementing...`);
    const supplementCount = examConfig.questionCount - finalQuestions.length;
    
    const supplementPrompt = `Generate ${supplementCount} additional theory/essay questions based on general ${examConfig.examType} principles.
                              Make them creative and varied. Return as JSON array.`;
    
    try {
      const supplementResponse = await callOpenRouterApi(supplementPrompt, profile);
      let cleanResponse = supplementResponse;
      if (supplementResponse.includes('```json')) {
        cleanResponse = supplementResponse.split('```json')[1].split('```')[0];
      }
      const supplementData = JSON.parse(cleanResponse);
      const supplementQuestions = supplementData.questions || supplementData;
      finalQuestions.push(...supplementQuestions.slice(0, supplementCount));
    } catch (error) {
      console.warn('Failed to generate supplement questions:', error);
    }
  }
  
  // Step 5: Shuffle questions for variety
  for (let i = finalQuestions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [finalQuestions[i], finalQuestions[j]] = [finalQuestions[j], finalQuestions[i]];
  }
  
  // Step 6: Assign sequential IDs
  finalQuestions = finalQuestions.map((q, idx) => ({
    ...q,
    id: `q${idx + 1}`,
    order: idx + 1
  }));
  
  console.log(`Generation complete! Created ${finalQuestions.length} questions`);
  return finalQuestions;
};

// Batch generation for other use cases (MCQs, etc.)
export const generateExamInBatches = async (
  examConfig: any,
  profile: UserProfile,
  batchSize: number = 10
) => {
  const totalQuestions = examConfig.questionCount;
  const batches = Math.ceil(totalQuestions / batchSize);
  let allQuestions: any[] = [];
  const usedTopics = new Set(); // Track used topics for variety
  
  for (let i = 0; i < batches; i++) {
    const questionsInBatch = Math.min(batchSize, totalQuestions - (i * batchSize));
    
    // Add variety instruction based on batch number
    const varietyHint = i > 0 ? `\nIMPORTANT: Generate DIFFERENT questions than previous batches. Avoid repeating topics or question styles.` : '';
    
    const batchPrompt = `Generate ${questionsInBatch} unique multiple-choice questions.
                         ${varietyHint}
                         Exam Level: ${examConfig.examLevel}
                         Subject: ${examConfig.subject || 'General'}
                         ${examConfig.courseOutline ? `Based on this course outline: ${examConfig.courseOutline.substring(0, 2000)}` : ''}
                         
                         Requirements:
                         - Each question must be UNIQUE
                         - Vary difficulty levels
                         - Cover different topics
                         - Include plausible distractors
                         
                         Return ONLY valid JSON in format: {"questions": [{"text": "", "options": [], "correct": 0, "explanation": ""}]}`;
    
    try {
      const response = await callOpenRouterApi(batchPrompt, profile, 
        `You are generating batch ${i + 1} of ${batches}. Ensure questions in this batch are DIFFERENT from typical patterns. Be creative and varied. Return ONLY valid JSON.`);
      
      let cleanResponse = response;
      if (response.includes('```json')) {
        cleanResponse = response.split('```json')[1].split('```')[0];
      } else if (response.includes('```')) {
        cleanResponse = response.split('```')[1].split('```')[0];
      }
      
      const batchQuestions = JSON.parse(cleanResponse);
      const questions = batchQuestions.questions || batchQuestions;
      
      // Track topics to ensure variety
      questions.forEach((q: any) => {
        if (q.topic) usedTopics.add(q.topic);
      });
      
      allQuestions = [...allQuestions, ...questions];
      
      // Small delay between batches to avoid rate limits
      if (i < batches - 1) {
        await sleep(1000);
      }
    } catch (error) {
      console.error(`Error generating batch ${i + 1}:`, error);
      throw error;
    }
  }
  
  return { questions: allQuestions };
};