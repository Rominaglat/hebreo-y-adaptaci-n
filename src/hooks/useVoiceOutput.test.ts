import { describe, it, expect } from 'vitest';
import { speechLangFor } from './useVoiceOutput';

describe('speechLangFor', () => {
  it('reads Spanish answers in Spanish and Hebrew ones in Hebrew', () => {
    expect(speechLangFor('¡Hola! La palabra "שלום" significa paz.')).toBe('es-MX');
    expect(speechLangFor('שלום, מה שלומך היום?')).toBe('he-IL');
    expect(speechLangFor('')).toBe('es-MX');
  });
});
