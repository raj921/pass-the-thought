import { STAGES } from "./model";
import type { Range } from "./parts";

const KB = [9345, 338, 672];
const size = (stage: number) => (stage === 0 ? KB[0] : KB[stage % 2 === 1 ? 1 : 2]);

/** Say in plain words what someone's part of the model does. */
export function describe(part: Range) {
  const stages = Array.from({ length: part.to - part.from + 1 }, (_, i) => part.from + i);
  const jobs = [
    stages.includes(0) && "You are the voice. You turn each finished thought into a word.",
    stages.some((s) => s % 2 === 1) && "You look back over the story to see which earlier words matter.",
    stages.some((s) => s > 0 && s % 2 === 0) && "You add what the model learned about words in training.",
  ].filter((j): j is string => Boolean(j));
  const mb = stages.reduce((sum, s) => sum + size(s), 0) / 1000;
  return {
    title: stages.length === STAGES ? "You are the whole AI" : `You are ${stages.length} of its ${STAGES} parts`,
    jobs,
    size: `${mb.toFixed(1)} MB`,
  };
}

export const NAMES = [
  "Otter", "Heron", "Fox", "Panda", "Gecko", "Moose", "Robin", "Koala", "Tiger", "Whale", "Llama", "Crane",
  "Bison", "Lemur", "Raven", "Hippo", "Camel", "Puffin", "Badger", "Falcon", "Turtle", "Rabbit", "Dolphin", "Parrot",
];
/** Nobody types a name, so nobody's name is collected. */
export const animal = () => NAMES[Math.floor(Math.random() * NAMES.length)];
