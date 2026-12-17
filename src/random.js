import { randomInt } from 'node:crypto';

// Unpredictable replacement for Math.random (roles, tie-breaks and room codes must not be guessable).
export const secureRandom = () => randomInt(0, 2 ** 47) / 2 ** 47;
