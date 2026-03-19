export interface ColorOptions {
  forceColor: boolean;
  noColor: boolean;
}

export interface Colors {
  red: (s: string) => string;
  cyan: (s: string) => string;
  yellow: (s: string) => string;
  dim: (s: string) => string;
  bold: (s: string) => string;
  bgRed: (s: string) => string;
  levelColor: (level: string) => (s: string) => string;
  reset: string;
}

const RESET = "\x1b[0m";

const ANSI = {
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  bgRed: "\x1b[97;41m",
  dimDarkGray: "\x1b[2;90m",
} as const;

const LEVEL_CODES: Record<string, string> = {
  fatal: ANSI.bgRed,
  error: ANSI.red,
  warn: ANSI.yellow,
  info: ANSI.cyan,
  debug: ANSI.dim,
  trace: ANSI.dimDarkGray,
};

function wrap(code: string): (s: string) => string {
  return (s: string) => `${code}${s}${RESET}`;
}

const identity = (s: string): string => s;

function shouldColorize(options: ColorOptions): boolean {
  if (options.noColor || process.env["NO_COLOR"] !== undefined) {
    return false;
  }
  if (options.forceColor) {
    return true;
  }
  return !!process.stdout.isTTY;
}

export function createColors(options: ColorOptions): Colors {
  const enabled = shouldColorize(options);

  if (!enabled) {
    return {
      red: identity,
      cyan: identity,
      yellow: identity,
      dim: identity,
      bold: identity,
      bgRed: identity,
      levelColor: (_level: string) => identity,
      reset: "",
    };
  }

  return {
    red: wrap(ANSI.red),
    cyan: wrap(ANSI.cyan),
    yellow: wrap(ANSI.yellow),
    dim: wrap(ANSI.dim),
    bold: wrap(ANSI.bold),
    bgRed: wrap(ANSI.bgRed),
    levelColor: (level: string) => {
      const code = LEVEL_CODES[level.toLowerCase()];
      if (code) {
        return wrap(code);
      }
      return identity;
    },
    reset: RESET,
  };
}
