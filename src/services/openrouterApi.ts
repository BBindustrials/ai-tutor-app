// src/services/openrouterApi.ts
import { UserProfile } from '../types';


const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const callOpenRouterApi = async (prompt: string, profile: UserProfile, systemMessage?: string) => {
  const apiKey = process.env.REACT_APP_DEEPSEEK_API_KEY;
  
  if (!apiKey) {
    throw new Error('OpenRouter API key is not configured. Please check your environment variables.');
  }

  const messages = [];
  
  // Add system message if provided, otherwise use default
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
                code blocks, LaTeX for math, and other formatting elements. Maintain a natural, professional tone.`
    });
  }
  
  // Add user prompt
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
        model: 'deepseek/deepseek-r1',
        messages,
        temperature: 0.7,
        max_tokens: 2000,
        stream: false
      })
    });

    if (response.status === 401) {
      throw new Error('Invalid API key. Please check your OpenRouter API key configuration.');
    }
    
    if (response.status === 429) {
      throw new Error('Rate limit exceeded. Please wait a moment and try again.');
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