import { GameSettings, SimulationState } from './types';
import { DEFAULT_SETTINGS } from './portData';

const SAVE_PREFIX = 'pcs_v2_save_';
const SETTINGS_KEY = 'pcs_v2_settings';

export interface SaveSlotMeta {
  slotId: string;
  label: string;
  savedAtIso: string;
  portName: string;
  mode: string;
  shift: string;
  simTimeSec: number;
  vesselCount: number;
}

export function saveGameToSlot(slotId: string, label: string, state: SimulationState): void {
  try {
    const payload = {
      meta: {
        slotId,
        label,
        savedAtIso: new Date().toISOString(),
        portName: state.portName,
        mode: state.mode,
        shift: state.shift,
        simTimeSec: state.simTimeSec,
        vesselCount: state.vessels.filter((v) => v.navStatus !== 'DEPARTED').length,
      },
      state,
    };
    localStorage.setItem(`${SAVE_PREFIX}${slotId}`, JSON.stringify(payload));
    localStorage.setItem('pcs_v2_last_slot', slotId);
  } catch (err) {
    console.error('Failed to save simulation:', err);
  }
}

export function loadGameFromSlot(slotId: string): SimulationState | null {
  try {
    const raw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.state ?? null;
  } catch {
    return null;
  }
}

export function listSaveSlots(): SaveSlotMeta[] {
  const slots = ['autosave', 'slot1', 'slot2', 'slot3'];
  const result: SaveSlotMeta[] = [];
  for (const s of slots) {
    try {
      const raw = localStorage.getItem(`${SAVE_PREFIX}${s}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.meta) result.push(parsed.meta);
      }
    } catch {
      // ignore corrupted slot
    }
  }
  return result;
}

export function loadLastSave(): SimulationState | null {
  try {
    const last = localStorage.getItem('pcs_v2_last_slot');
    if (last) {
      const s = loadGameFromSlot(last);
      if (s) return s;
    }
    const slots = listSaveSlots();
    if (slots.length > 0) {
      return loadGameFromSlot(slots[0].slotId);
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      graphics: { ...DEFAULT_SETTINGS.graphics, ...parsed.graphics },
      audio: { ...DEFAULT_SETTINGS.audio, ...parsed.audio },
      radio: { ...DEFAULT_SETTINGS.radio, ...parsed.radio },
      controls: {
        ...DEFAULT_SETTINGS.controls,
        ...parsed.controls,
        shortcuts: { ...DEFAULT_SETTINGS.controls.shortcuts, ...parsed.controls?.shortcuts },
      },
      gameplay: { ...DEFAULT_SETTINGS.gameplay, ...parsed.gameplay },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}
