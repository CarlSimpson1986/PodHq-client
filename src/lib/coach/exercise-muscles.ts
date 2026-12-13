import type { Muscle } from "react-body-highlighter";

// Muscles worked, for the body diagram shown when an exercise has no video,
// YouTube clip or position photo (2026-12-13). Only exercises without one
// are listed; Carl checks each list like the safety tips. Names are
// react-body-highlighter's (upper-back = lats/rhomboids; no hip flexors).
export const EXERCISE_MUSCLES: Record<string, Muscle[]> = {
  wall_push_up: ["chest", "triceps", "front-deltoids"],
  archer_push_up: ["chest", "triceps", "front-deltoids"],
  pike_push_up: ["front-deltoids", "triceps", "trapezius"],
  elevated_pike_push_up: ["front-deltoids", "triceps", "trapezius"],
  wall_handstand_hold: ["front-deltoids", "triceps", "trapezius", "abs"],
  plank_shoulder_taps: ["abs", "obliques", "front-deltoids"],
  dead_hang: ["forearm", "upper-back"],
  negative_pull_up: ["upper-back", "biceps", "forearm"],
  prone_y_t_raise: ["back-deltoids", "trapezius", "upper-back"],
  reverse_snow_angel: ["back-deltoids", "trapezius", "upper-back", "lower-back"],
  bodyweight_bulgarian_split_squat: ["quadriceps", "gluteal", "hamstring"],
  assisted_pistol_squat: ["quadriceps", "gluteal"],
  single_leg_hip_thrust: ["gluteal", "hamstring"],
  bodyweight_reverse_lunge: ["quadriceps", "gluteal", "hamstring"],
  lateral_lunge: ["quadriceps", "gluteal", "adductor"],
  bodyweight_step_up: ["quadriceps", "gluteal"],
  bodyweight_calf_raise: ["calves"],
  single_leg_calf_raise: ["calves"],
  wall_sit: ["quadriceps", "gluteal"],
  tuck_hollow_hold: ["abs"],
  hollow_body_hold: ["abs", "obliques"],
  hollow_body_rock: ["abs", "obliques"],
  tuck_l_sit: ["abs", "triceps", "quadriceps"],
  l_sit: ["abs", "triceps", "quadriceps"],
  bird_dog: ["lower-back", "gluteal", "abs"],
  squat_thrust: ["quadriceps", "chest", "abs", "front-deltoids"],
  skater_jump: ["quadriceps", "gluteal", "abductors", "calves"],
  bear_crawl: ["front-deltoids", "abs", "quadriceps", "triceps"],
};

export const MUSCLE_LABELS: Record<Muscle, string> = {
  trapezius: "Traps",
  "upper-back": "Upper back",
  "lower-back": "Lower back",
  chest: "Chest",
  biceps: "Biceps",
  triceps: "Triceps",
  forearm: "Forearms",
  "back-deltoids": "Rear shoulders",
  "front-deltoids": "Front shoulders",
  abs: "Abs",
  obliques: "Obliques",
  adductor: "Inner thighs",
  abductors: "Outer hips",
  hamstring: "Hamstrings",
  quadriceps: "Quads",
  calves: "Calves",
  gluteal: "Glutes",
  head: "Head",
  neck: "Neck",
  knees: "Knees",
  "left-soleus": "Calves",
  "right-soleus": "Calves",
};

export function getExerciseMuscles(key: string): Muscle[] | undefined {
  return EXERCISE_MUSCLES[key];
}
