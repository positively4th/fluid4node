import os from "os";
import path from "path";
import { loadLib, FluidSynthLib } from "./api-wrapper";
import { debug as d } from "debug";

const debug = d("fluid4node");

const osType = os.type() as "Windows_NT" | "Darwin" | "Linux";

const FLUID_FAILED = -1;

const specByOSType = {
  Linux: {
    drivers: ["jack", "alsa", "pulseaudio", "alsa_raw", "alsa_seq"],
    libs: [
      "libfluidsynth.so.3",
      "libfluidsynth.so.2",
      "../libs/linux/libfluidsynth.so.1",
      "libfluidsynth.so.1",
    ],
  },
  Darwin: {
    drivers: ["coreaudio"],
    libs: [
      "libfluidsynth.3.dylib",
      "/opt/homebrew/lib/libfluidsynth.3.dylib",
      "/usr/local/lib/libfluidsynth.3.dylib",
      "../libs/darwin/libfluidsynth.2.3.5.dylib",
    ],
  },
  Windows_NT: {
    drivers: ["dsound", "winmidi"],
    libs: [
      "../libs/win/libfluidsynth64.dll",
      "../libs/win/libfluidsynth32.dll",
      "libfluidsynth-3.dll",
      "libfluidsynth.dll",
    ],
  },
};

interface Spec {
  drivers: string[];
  libs: string[];
  soundFonts: string[];
  /**
   * 8000 - 96000 (kHz)
   */
  sampleRate: number;
}

var spec0 = {
  drivers: [
    ...specByOSType.Windows_NT.drivers,
    ...specByOSType.Linux.drivers,
    ...specByOSType.Darwin.drivers,
  ],
  libs: [
    ...specByOSType.Windows_NT.libs,
    ...specByOSType.Linux.libs,
    ...specByOSType.Darwin.libs,
  ],
  soundFonts: ["../sf2/FluidR3_GM.sf2"],
};

export = (spec: Partial<Spec> = {}) => {
  const moduleDir = __dirname;
  spec.drivers = spec.drivers || specByOSType[osType].drivers || spec0.drivers;
  spec.libs = spec.libs || specByOSType[osType].libs || spec0.libs;
  spec.soundFonts = spec.soundFonts || spec0.soundFonts;
  spec.sampleRate = spec.sampleRate || 44100;

  class Fluid4NodeError {
    name: string;
    message: any;
    spec: any;
    stack: string | undefined;
    constructor(message: string, detail?: any) {
      this.name = "Fluid4NodeError";
      this.message = message;
      this.spec = detail || {};
      this.stack = new Error().stack;
    }
  }

  function processPath(_path: string) {
    const normalizedPath = path.normalize(
      _path.startsWith("../") || _path.startsWith("./")
        ? path.join(moduleDir, _path)
        : _path
    );
    return path.resolve(normalizedPath);
  }

  /**
   * A bare library name (no directory part) is left to the system loader's
   * search path; anything else is resolved like other paths.
   */
  function processLibPath(_path: string) {
    return path.basename(_path) === _path ? _path : processPath(_path);
  }

  function initLib(libs: string[]): FluidSynthLib {
    const failedLibs = {} as { [libPath: string]: string };
    var i = 0;
    var lib;
    while (i < libs.length && !lib) {
      const path = processLibPath(libs[i++]);
      debug(`Trying native library ${path}`);
      try {
        lib = loadLib(path);
        debug(`Using native library ${path}`);
      } catch (e) {
        failedLibs[path] = (e as Error).message;
      }
    }
    if (!lib) {
      throw new Fluid4NodeError(
        "Could not wrap any native library from list: " + libs.join(", "),
        failedLibs
      );
    }
    return lib;
  }

  function initSynth(lib: any, synth: any, settings: any, drivers: string[]) {
    var driverMask = {} as { [driverOption: string]: boolean };
    lib.fluid_settings_foreach_option(
      settings,
      "audio.driver",
      null,
      (_data: any, _name: any, option: string) => {
        driverMask[option] = true;
      }
    );

    const failedDrivers = {} as { [driverName: string]: any };

    var i = 0;
    while (i < drivers.length) {
      const drv = drivers[i++];
      if (!driverMask[drv]) {
        failedDrivers[drv] = "Masked";
        continue;
      }
      try {
        lib.fluid_settings_setstr(settings, "audio.driver", drv);
        const driver = lib.new_fluid_audio_driver(settings, synth);
        if (driver) {
          return driver;
        }
        failedDrivers[drv] = "Failed to create audio driver";
      } catch (e) {
        failedDrivers[drv] = e;
      }
    }
    throw new Fluid4NodeError(
      "Could not create sytnth with and driver from: " + drivers.join(", "),
      failedDrivers
    );
  }

  function initSoundFonts(lib: any, synth: any, soundFonts: string[]) {
    var res = {} as { [path: string]: number };
    soundFonts.forEach(function (sfPath0) {
      var sfPath = processPath(sfPath0);
      var sf2Id = lib.fluid_synth_sfload(synth, sfPath, 0);

      if (res.hasOwnProperty(sfPath)) {
        throw new Fluid4NodeError("Soundfont already loaded: " + sfPath);
      }
      if (sf2Id === FLUID_FAILED) {
        throw new Fluid4NodeError("Could load soundfont: " + sfPath);
      }
      res[sfPath] = sf2Id;
    });
    return res;
  }

  const lib = initLib(spec.libs);
  const settings = lib.new_fluid_settings();
  debug(`spec.sampleRate: ${spec.sampleRate}`);

  // This cannot be changed at runtime, so set it before creating the synth
  lib.fluid_settings_setnum(settings, "synth.sample-rate", spec.sampleRate);
  const synth = lib.new_fluid_synth(settings);
  const driver = initSynth(lib, synth, settings, spec.drivers!);

  if (spec.soundFonts.length > 0) {
    var soundFonts = initSoundFonts(lib, synth, spec.soundFonts);
  }

  const api = {
    FLUID_FAILED: FLUID_FAILED,
    getLib: function () {
      return lib;
    },
    getFailedLibs: () => [],
    setGain: (gain: number) => lib.fluid_synth_set_gain(synth, gain),
    /**
     *
     * @param voices - number of voices: 1-256
     */
    setPolyphony: (voices: number) =>
      lib.fluid_synth_set_polyphony(synth, voices),
    getSynth: () => synth,
    programChange: (chan: number, program: number) =>
      lib.fluid_synth_program_change(synth, chan, program),
    bankSelect: (chan: number, bank: number) =>
      lib.fluid_synth_program_change(synth, chan, bank),
    noteOn: (chan: number, key: number, vel: number) =>
      lib.fluid_synth_noteon(synth, chan, key, vel),
    noteOff: (chan: number, key: number) =>
      lib.fluid_synth_noteoff(synth, chan, key),
    destroy: () => {
      // FluidSynth requires the audio driver to go before the synth it renders.
      lib.delete_fluid_audio_driver(driver);
      for (var key in soundFonts) {
        lib.fluid_synth_sfunload(synth, soundFonts[key], 0);
      }
      lib.delete_fluid_synth(synth);
      lib.delete_fluid_settings(settings);
    },
  };

  return api;
};
