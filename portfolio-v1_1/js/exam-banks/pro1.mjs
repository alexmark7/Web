// Questions: { prompt, answer, code?, explanation? }.
// For Java editor questions, set type: "java" and optionally provide starterCode.
// A UML image can be attached as diagram: { src, alt }.
// Templates: (integer) => a question. Use integer(min, max) for inclusive bounds.
export const pro1 = {
  questions: [
    {
      prompt: "What does void mean in a Java method signature?",
      answer: "The method does not return a value.",
    },
  ],
  templates: [
    integer => {
      const repeats = integer(2, 5);

      return {
        type: "java",
        prompt: `A Counter object named counter already exists. Use the UML diagram to write a for loop that calls increment() on counter ${repeats} times.`,
        diagram: {
          src: "images/pro1-counter-uml.png",
          alt: "Counter class with a private int value and public methods increment(): void and getValue(): int.",
        },
        starterCode: "// Write your loop here.\n",
        answer: `for (int i = 0; i < ${repeats}; i++) {\n    counter.increment();\n}`,
        explanation: `The loop body runs ${repeats} times and calls the instance method once per iteration.`,
      };
    },
  ],
};
