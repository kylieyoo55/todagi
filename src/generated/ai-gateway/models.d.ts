export type { GeneratedModelsBySurface } from "@lovable.dev/ai-gateway";

/* MIT License

Copyright (c) 2026 Elevenlabs.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
declare namespace ModelContract_4cfdd16047d6c08e {
export type paths = Record<string, never>;
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        
        AudioResponse: Blob;
        Request_EffectsSpecInput: {
            background_noise_id?: string | null;
            distance?: number | null;
            environment_id?: string | null;
            filter_preset_id?: string | null;
            pan?: number | null;
            seed?: number | null;
            send_level?: number | null;
        } & {
            [key: string]: unknown;
        };
        Request_PronunciationDictionaryVersionLocator: {
            pronunciation_dictionary_id: string;
            version_id?: string | null;
        } & {
            [key: string]: unknown;
        };
        Request_VoiceSettings: {
            similarity_boost?: number | null;
            speed?: number | null;
            stability?: number | null;
            style?: number | null;
            use_speaker_boost?: boolean | null;
        } & {
            [key: string]: unknown;
        };
        SpeechRequest: {
            apply_language_text_normalization?: boolean;
            
            apply_text_normalization?: "auto" | "on" | "off";
            audio_effects?: components["schemas"]["Request_EffectsSpecInput"] | null;
            
            language_code?: ("af" | "ar" | "as" | "az" | "be" | "bg" | "bn" | "bs" | "ca" | "ceb" | "cs" | "cy" | "da" | "de" | "el" | "en" | "es" | "et" | "fa" | "fi" | "fil" | "fr" | "ga" | "gl" | "gu" | "ha" | "he" | "hi" | "hr" | "hu" | "hy" | "id" | "is" | "it" | "ja" | "jv" | "ka" | "kk" | "kn" | "ko" | "ky" | "lb" | "ln" | "lt" | "lv" | "mk" | "ml" | "mr" | "ms" | "ne" | "nl" | "no" | "ny" | "pa" | "pl" | "ps" | "pt" | "ro" | "ru" | "sd" | "sk" | "sl" | "so" | "sr" | "sv" | "sw" | "ta" | "te" | "th" | "tr" | "uk" | "ur" | "vi" | "zh") | null;
            
            model: "elevenlabs/eleven_v3";
            output_format?: ("mp3_22050_32" | "mp3_24000_48" | "mp3_44100_32" | "mp3_44100_64" | "mp3_44100_96" | "mp3_44100_128" | "mp3_44100_192" | "pcm_8000" | "pcm_16000" | "pcm_22050" | "pcm_24000" | "pcm_32000" | "pcm_44100" | "pcm_48000" | "ulaw_8000" | "alaw_8000" | "opus_48000_32" | "opus_48000_64" | "opus_48000_96" | "opus_48000_128" | "opus_48000_192") | null;
            pronunciation_dictionary_locators?: components["schemas"]["Request_PronunciationDictionaryVersionLocator"][] | null;
            seed?: number | null;
            stream_format?: "audio" | null;
            text: string;
            use_pvc_as_ivc?: boolean;
            
            voice_id: "hpp4J3VqNfWAUOO0d1Us" | "gOupLcAkjEnguROwi4oS" | "OZ0L6eISlOejga3XjDFt" | "WQP7cQUF5aAS6Axh5yaa" | "jSuBIjxMKhqIfb0wCK1F" | "6WwXjDDEMyNmFG95zycZ" | "5OSluWlAJntR1KG2pWaB" | "dvbL7qkNGZY1IqPGZAjM" | "10NkTYmU7tSz3Kkl3Lex" | "ktkP7Nsj67dw2zcplQYt" | "BFd5oBc2DDna33pSi4Gf" | "QtY3JBOUKEB5xzrRfOKc" | "7QN34D2r3hCNwbOYIeK0" | "g7LVvkPWALzPxOQbF6OE" | "l7kNoIfnJKPg7779LI2t" | "AaOhDHYJ1XLZk74lXhdE" | "8dEUmyPMdDdK91vboYih" | "fnYMz3F5gMEDGMWcH1ex" | "22N9cF8z0o7y23njdyaY" | "FrS6cKLB1wg4WYgPa9GW" | "YX3sKAzF8vRYXlehXyAf" | "Dh68koMHNSYl8A1jH9Je";
            voice_settings?: components["schemas"]["Request_VoiceSettings"] | null;
        } & {
            [key: string]: unknown;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;

}
/* The MIT License

Copyright (c) OpenAI (https://openai.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
 */
declare namespace ModelContract_2cd0b36f7d297877 {
export type paths = Record<string, never>;
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        GatewayErrorResponse: {
            error: {
                code?: string | null;
                message: string;
                metadata?: {
                    provider_name?: unknown;
                    raw?: unknown;
                };
                param?: unknown;
                type?: string;
            };
            usage?: {
                [key: string]: unknown;
            };
        };
        Output_CreateTranscriptionResponseJson: {
            languages?: components["schemas"]["Output_TranscriptionLanguage"][];
            logprobs?: {
                bytes?: number[];
                logprob?: number;
                token?: string;
            }[];
            text: string;
            usage?: components["schemas"]["Output_TranscriptTextUsageTokens"] | components["schemas"]["Output_TranscriptTextUsageDuration"];
        };
        Output_CreateTranscriptionResponseStreamEvent: components["schemas"]["Output_TranscriptTextSegmentEvent"] | components["schemas"]["Output_TranscriptTextDeltaEvent"] | components["schemas"]["Output_TranscriptTextDoneEvent"];
        Output_TranscriptionLanguage: {
            code: string;
        };
        Output_TranscriptTextDeltaEvent: {
            delta: string;
            logprobs?: {
                bytes?: number[];
                logprob?: number;
                token?: string;
            }[];
            segment_id?: string;
            
            type: "transcript.text.delta";
        };
        Output_TranscriptTextDoneEvent: {
            languages?: components["schemas"]["Output_TranscriptionLanguage"][];
            logprobs?: {
                bytes?: number[];
                logprob?: number;
                token?: string;
            }[];
            text: string;
            
            type: "transcript.text.done";
            usage?: components["schemas"]["Output_TranscriptTextUsageTokens"];
        };
        Output_TranscriptTextSegmentEvent: {
            
            end: number;
            id: string;
            speaker: string;
            
            start: number;
            text: string;
            
            type: "transcript.text.segment";
        };
        Output_TranscriptTextUsageDuration: {
            
            seconds: number;
            
            type: "duration";
        };
        Output_TranscriptTextUsageTokens: {
            input_token_details?: {
                audio_tokens?: number;
                text_tokens?: number;
            };
            input_tokens: number;
            output_tokens: number;
            total_tokens: number;
            
            type: "tokens";
        };
        TranscriptionEvent: components["schemas"]["Output_CreateTranscriptionResponseStreamEvent"] | components["schemas"]["GatewayErrorResponse"];
        
        TranscriptionInclude: "logprobs";
        TranscriptionRequest: {
            chunking_strategy?: ("auto" | components["schemas"]["VadConfig"]) | null;
            
            file: Blob;
            include?: components["schemas"]["TranscriptionInclude"][];
            keywords?: string[];
            known_speaker_names?: string[];
            known_speaker_references?: string[];
            language?: string;
            languages?: string[];
            
            model: "openai/gpt-transcribe";
            prompt?: string;
            
            response_format?: "json" | "text";
            stream?: boolean | null;
            
            temperature?: number;
        };
        TranscriptionResponse: components["schemas"]["Output_CreateTranscriptionResponseJson"] | string;
        VadConfig: {
            
            prefix_padding_ms?: number;
            
            silence_duration_ms?: number;
            
            threshold?: number;
            
            type: "server_vad";
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;

}
declare module "@lovable.dev/ai-gateway" {
  interface GeneratedModelsBySurface {
    "chat-completions": "google/gemini-2.5-flash-image" | "google/gemini-3-flash-preview" | "google/gemini-3-pro-image" | "google/gemini-3.1-flash-image" | "google/gemini-3.1-flash-lite" | "google/gemini-3.1-pro-preview" | "google/gemini-3.5-flash" | "google/gemini-3.7-flash" | "google/gemini-3.8-flash" | "openai/chat-latest" | "openai/gpt-5" | "openai/gpt-5-mini" | "openai/gpt-5-nano" | "openai/gpt-5.2" | "openai/gpt-5.4" | "openai/gpt-5.4-mini" | "openai/gpt-5.4-nano" | "openai/gpt-5.5" | "openai/gpt-5.6-luna" | "openai/gpt-5.6-sol" | "openai/gpt-5.6-terra" | "openai/gpt-6-astra";
    "responses": "openai/chat-latest" | "openai/gpt-5" | "openai/gpt-5-mini" | "openai/gpt-5-nano" | "openai/gpt-5.2" | "openai/gpt-5.4" | "openai/gpt-5.4-mini" | "openai/gpt-5.4-nano" | "openai/gpt-5.4-pro" | "openai/gpt-5.5" | "openai/gpt-5.5-pro" | "openai/gpt-5.6-luna" | "openai/gpt-5.6-sol" | "openai/gpt-5.6-terra" | "openai/gpt-6-astra";
    "messages": never;
    "interactions": never;
    "image-generation": "google/gemini-2.5-flash-image" | "google/gemini-3-pro-image" | "google/gemini-3.1-flash-image" | "google/gemini-3.1-flash-lite-image" | "openai/gpt-image-2";
    "image-edit": "openai/gpt-image-2";
    "embeddings": "google/gemini-embedding-001" | "google/gemini-embedding-2" | "openai/text-embedding-3-large" | "openai/text-embedding-3-small";
    "speech": "elevenlabs/eleven_v3" | "google/gemini-2.5-flash-lite-preview-tts" | "google/gemini-2.5-flash-tts" | "google/gemini-2.5-pro-tts" | "google/gemini-3.1-flash-tts-preview" | "openai/gpt-4o-mini-tts";
    "transcription": "google/gemini-3.5-transcribe" | "openai/gpt-4o-mini-transcribe" | "openai/gpt-4o-transcribe" | "openai/gpt-transcribe";
    "music": "elevenlabs/music_v2";
    "videos": "google/gemini-omni-1.1-flash" | "google/veo-3.1" | "google/veo-3.1-fast" | "google/veo-3.1-lite";
    "systemone": never;
    "live": never;
  }
  interface ModelDeprecations {
    "google/gemini-2.5-flash-image": { replacedBy: "google/gemini-3-pro-image" };
    "google/gemini-2.5-flash-lite-preview-tts": { replacedBy: "google/gemini-2.5-flash-tts" };
    "google/gemini-3.1-flash-image": Record<string, never>;
    "google/gemini-3.5-flash": { replacedBy: "google/gemini-3.8-flash" };
    "google/gemini-3.7-flash": { replacedBy: "google/gemini-3.8-flash" };
    "openai/gpt-4o-mini-transcribe": Record<string, never>;
    "openai/gpt-4o-mini-tts": Record<string, never>;
    "openai/gpt-4o-transcribe": Record<string, never>;
    "openai/gpt-5": { replacedBy: "openai/gpt-5.6-sol" };
    "openai/gpt-5-mini": { replacedBy: "openai/gpt-5.6-terra" };
    "openai/gpt-5-nano": { replacedBy: "openai/gpt-5.6-luna" };
    "openai/gpt-5.2": { replacedBy: "openai/gpt-5.6-sol" };
    "openai/gpt-5.4-nano": { replacedBy: "openai/gpt-6-luna" };
    "openai/gpt-5.4-pro": { replacedBy: "openai/gpt-5.5-pro" };
  }
  interface ModelRetirements {
    "anthropic/claude-haiku-4-5": { replacedBy: "anthropic/claude-haiku-5-5" };
    "google/gemini-2.5-flash": { replacedBy: "google/gemini-3.8-flash" };
    "google/gemini-2.5-flash-image-preview": { replacedBy: "google/gemini-2.5-flash-image" };
    "google/gemini-2.5-flash-lite": { replacedBy: "google/gemini-3.1-flash-lite" };
    "google/gemini-2.5-pro": { replacedBy: "google/gemini-3.8-flash" };
    "google/gemini-3-pro-image-preview": { replacedBy: "google/gemini-3-pro-image" };
    "google/gemini-3-pro-preview": { replacedBy: "google/gemini-3.1-pro-preview" };
    "google/gemini-3.1-flash-image-preview": { replacedBy: "google/gemini-3.1-flash-image" };
    "google/gemini-3.1-flash-lite-preview": { replacedBy: "google/gemini-3.1-flash-lite" };
    "google/gemini-3.6-flash": { replacedBy: "google/gemini-3.8-flash" };
    "google/gemini-embedding-2-preview": { replacedBy: "google/gemini-embedding-2" };
    "openai/gpt-image-1-mini": { replacedBy: "openai/gpt-image-2.5-flare" };
  }
  interface SpeechFieldsByModel {
    "elevenlabs/eleven_v3": ModelContract_4cfdd16047d6c08e.components["schemas"]["SpeechRequest"];
  }
  interface SpeechResponseByModel {
    "elevenlabs/eleven_v3": ModelContract_4cfdd16047d6c08e.components["schemas"]["AudioResponse"];
  }
  interface TranscriptionFieldsByModel {
    "openai/gpt-transcribe": ModelContract_2cd0b36f7d297877.components["schemas"]["TranscriptionRequest"];
  }
  interface TranscriptionResponseByModel {
    "openai/gpt-transcribe": ModelContract_2cd0b36f7d297877.components["schemas"]["TranscriptionResponse"];
  }
  interface TranscriptionEventByModel {
    "openai/gpt-transcribe": ModelContract_2cd0b36f7d297877.components["schemas"]["TranscriptionEvent"];
  }
}
