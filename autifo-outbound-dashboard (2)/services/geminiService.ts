import { GoogleGenAI } from "@google/genai";
import { Lead } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getObjectionHandler = async (lead: Lead, objectionType: string): Promise<string> => {
  try {
    const prompt = `
      You are a world-class cold calling sales coach for an AI receptionist service called "Autifo".
      The prospect is a ${lead.googleProfile.category} located in ${lead.suburb}, ${lead.state}.
      They have a Google rating of ${lead.googleProfile.rating.toFixed(1)} with ${lead.googleProfile.reviews} reviews.
      
      The caller just encountered this objection: "${objectionType}".
      
      Provide a punchy, 2-sentence rebuttal script that acknowledges the objection and pivots back to booking a demo. 
      Keep it casual, Australian context if relevant, and professional.
      Do not include "Here is a script:" just give the text.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });

    return response.text || "Sorry, I couldn't generate a script right now.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error connecting to AI Coach.";
  }
};

export const getOpenerScript = async (lead: Lead): Promise<string> => {
    try {
      const prompt = `
        Write a cold call opener for a business named "${lead.businessName}" (${lead.googleProfile.category}) in ${lead.suburb}.
        Mention we help businesses like theirs handle missed calls automatically. 
        Keep it very short (under 15 seconds speaking time).
      `;
  
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });
  
      return response.text || "Hey, is this the owner?";
    } catch (error) {
      console.error("Gemini API Error:", error);
      return "Hi, I'm calling from Autifo regarding your missed calls.";
    }
  };