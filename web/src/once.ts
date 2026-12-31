// One gesture does one thing. What is done often puts another button, or the next line, where the pointer or the keyboard
// is: the second click of a double one, or a key that is held down, would act on that too.

// What the browser tells of a click, how many there were in a row, or of a key, whether it is held down.
export type Gesture = { detail: number } | { key: string; repeat: boolean };
export const isAgain = (gesture: Gesture): boolean =>
  "key" in gesture
    ? gesture.repeat && (gesture.key === "Enter" || gesture.key === " ")
    : gesture.detail > 1;
