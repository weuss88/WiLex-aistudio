import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function processLegalEvent(transcription: string) {
  const model = ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Transforme cette transcription brute d'un événement juridique en deux comptes-rendus distincts :
1. Un rapport technique pour le cabinet d'avocats (langage juridique précis).
2. Un compte-rendu simplifié pour le client (langage clair et rassurant).

Transcription : "${transcription}"

Réponds au format JSON avec les champs : "technical" et "client".`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          technical: { type: Type.STRING },
          client: { type: Type.STRING }
        },
        required: ["technical", "client"]
      }
    }
  });

  const response = await model;
  return JSON.parse(response.text || "{}");
}

export async function parseCalendarEvent(prompt: string) {
  const model = ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Analyse cette demande pour créer un événement dans un agenda d'avocat.
Extrais les informations suivantes :
- Titre de l'événement
- Date (format YYYY-MM-DD)
- Heure (format HH:mm)
- Lieu
- Type (audience, reunion, ou deadline)

Demande : "${prompt}"

Si une information est manquante, essaie de la deviner intelligemment ou laisse vide.
Aujourd'hui nous sommes le ${new Date().toISOString().split('T')[0]}.

Réponds au format JSON.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          date: { type: Type.STRING },
          time: { type: Type.STRING },
          location: { type: Type.STRING },
          type: { type: Type.STRING, enum: ["audience", "reunion", "deadline"] }
        },
        required: ["title", "date", "time", "location", "type"]
      }
    }
  });

  const response = await model;
  return JSON.parse(response.text || "{}");
}

export async function transcribeAudio(base64Audio: string) {
  // Note: For a real app, we'd use a speech-to-text API or Gemini's multimodal capabilities.
  // Here we simulate the transcription or use Gemini if the audio is sent as a part.
  // For simplicity in this demo, we'll assume the text is already captured via Web Speech API or similar.
  // But if we had to use Gemini for audio:
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-native-audio-preview-12-2025",
    contents: [
      {
        inlineData: {
          mimeType: "audio/wav",
          data: base64Audio
        }
      },
      { text: "Retranscris cet enregistrement audio d'un avocat. Nettoie le texte pour qu'il soit lisible." }
    ]
  });
  return response.text;
}
