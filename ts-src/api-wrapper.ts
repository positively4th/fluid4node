import koffi from "koffi";

export const char_ptr = "const char *";
export const void_ptr = "void *";
const fluid_settings_t = void_ptr;
const fluid_synth_t = void_ptr;
const fluid_audio_driver_t = void_ptr;

/**
 * Callback type for fluid_settings_foreach_option:
 * void (*)(void *data, const char *name, const char *option)
 */
export const fluid_settings_foreach_option_t = koffi.pointer(
  koffi.proto("void fluid_settings_foreach_option_t(void *data, const char *name, const char *option)")
);

export const libSpec: { [name: string]: [any, any[]] } = {
  new_fluid_settings: [fluid_settings_t, []],
  delete_fluid_settings: ["void", [fluid_settings_t]],
  fluid_settings_setstr: ["int", [fluid_settings_t, char_ptr, char_ptr]],
  fluid_settings_setnum: ["int", [fluid_settings_t, char_ptr, "double"]],
  new_fluid_synth: [fluid_synth_t, [fluid_settings_t]],
  delete_fluid_synth: ["int", [fluid_synth_t]],
  new_fluid_audio_driver: [
    fluid_audio_driver_t,
    [fluid_settings_t, fluid_synth_t],
  ],
  delete_fluid_audio_driver: ["void", [fluid_audio_driver_t]],
  fluid_synth_sfload: ["int", [fluid_synth_t, char_ptr, "int"]],
  fluid_synth_sfunload: ["int", [fluid_synth_t, "int", "int"]],
  fluid_synth_noteon: ["int", [fluid_synth_t, "int", "int", "int"]],
  fluid_synth_noteoff: ["int", [fluid_synth_t, "int", "int"]],
  fluid_synth_bank_select: ["int", [fluid_synth_t, "int", "uint"]],
  fluid_synth_program_change: ["int", [fluid_synth_t, "int", "int"]],
  fluid_synth_set_gain: ["void", [fluid_synth_t, "float"]],
  fluid_synth_set_polyphony: ["int", [fluid_synth_t, "int"]],
  fluid_settings_foreach_option: [
    "void",
    [fluid_settings_t, char_ptr, void_ptr, fluid_settings_foreach_option_t],
  ],
};

/**
 * Loads the native library at libPath and binds every function in libSpec.
 * Throws if the library or any function cannot be found.
 */
export function loadLib(libPath: string): FluidSynthLib {
  const native = koffi.load(libPath);
  const lib = {} as { [name: string]: Function };
  for (const name of Object.keys(libSpec)) {
    const [ret, args] = libSpec[name];
    lib[name] = native.func(name, ret, args);
  }
  return lib as unknown as FluidSynthLib;
}

const FLUID_FAILED = -1;
const FLUID_OK = 0;
export type FLUID_OUTCOME = typeof FLUID_FAILED | typeof FLUID_OK;

export interface FluidSynthLib {
  new_fluid_settings: () => any;
  delete_fluid_settings: (settings: any) => void;
  fluid_settings_setstr: (
    settings: any,
    name: string,
    value: string
  ) => FLUID_OUTCOME;
  fluid_settings_setnum: (
    settings: any,
    name: string,
    value: number
  ) => FLUID_OUTCOME;
  new_fluid_synth: (settings: any) => any;
  delete_fluid_synth: (synth: any) => FLUID_OUTCOME;
  new_fluid_audio_driver: (settings: any, synth: any) => any;
  delete_fluid_audio_driver: (driver: any) => void;
  fluid_synth_sfload: (synth: any, sfPath: string, key: 0) => FLUID_OUTCOME;
  fluid_synth_sfunload: (
    synth: any,
    soundFont: number,
    key: 0
  ) => FLUID_OUTCOME;
  fluid_synth_noteon: (
    synth: any,
    chan: number,
    key: number,
    vel: number
  ) => FLUID_OUTCOME;
  fluid_synth_noteoff: (synth: any, chan: number, key: number) => FLUID_OUTCOME;
  fluid_synth_bank_select: (
    synth: any,
    chan: number,
    bank: number
  ) => FLUID_OUTCOME;
  fluid_synth_program_change: (
    synth: any,
    chan: number,
    program: number
  ) => FLUID_OUTCOME;
  fluid_synth_set_gain: (synth: any, gain: number) => void;
  fluid_synth_set_polyphony: (synth: any, voices: number) => FLUID_OUTCOME;
  fluid_settings_foreach_option: (
    settings: any,
    name: string,
    data: any,
    callback: any
  ) => void;
}
