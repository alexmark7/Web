import { pro1 } from "./exam-banks/pro1.mjs";
import { web1 } from "./exam-banks/web1.mjs";
import { createPracticeRound } from "./exam-session.mjs";

const banks = { pro1, web1 };
const initialized = new WeakSet();

function progressKey(course) {
  const { pathname } = new URL("exam-test.html", window.location.href);
  return `portfolio-exam-progress-v1:${pathname}:${course}`;
}

function readProgress(key) {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key));
    if (Array.isArray(saved?.round) && Array.isArray(saved.responses)
      && saved.responses.length < saved.round.length && typeof saved.draft === "string"
      && saved.round.every(question => typeof question?.prompt === "string" && typeof question.answer === "string")
      && saved.responses.every(answer => typeof answer === "string")) {
      return saved;
    }
  } catch {
    // Start a new round if the tab cannot restore its saved progress.
  }
  return null;
}

function showQuestionMaterials(container, { code: source, diagram }) {
  const code = container.querySelector(".exam-code");
  code.hidden = !source;
  code.firstElementChild.textContent = source ?? "";

  const figure = container.querySelector(".exam-diagram");
  const link = figure.querySelector("a");
  figure.querySelector("img")?.remove();
  figure.hidden = !diagram;
  if (diagram) {
    const image = document.createElement("img");
    image.alt = diagram.alt;
    image.src = diagram.src;
    figure.prepend(image);
    link.href = diagram.src;
  } else {
    link.removeAttribute("href");
  }
}

function initializeCoursePicker(training, requestedCourse) {
  const picker = training.querySelector(".exam-course-picker");
  const title = training.querySelector("#exam-test-title");
  const status = training.querySelector(".exam-status");
  const start = training.querySelector(".exam-start");
  const requested = [...picker.querySelectorAll("input")].find(input => input.value === requestedCourse);
  if (requested) requested.checked = true;

  function selectCourse() {
    const course = picker.querySelector("input:checked").value;
    const label = course.toUpperCase();
    const bank = banks[course];
    const count = bank.questions.length + bank.templates.length;

    title.textContent = `${label} practice test`;
    status.textContent = count
      ? `${count} ${count === 1 ? "question" : "questions"}. Review your answers at the end.`
      : `No ${label} questions have been added yet.`;
    start.href = `exam-test.html?course=${course}`;
    start.hidden = count === 0;
    start.textContent = readProgress(progressKey(course)) ? "Resume test" : "Start test";
  }

  picker.addEventListener("change", selectCourse);
  picker.disabled = false;
  selectCourse();
}

function initializeTest(training, course) {
  const status = training.querySelector(".exam-status");
  if (!Object.hasOwn(banks, course)) {
    status.textContent = "Choose a course to start a practice test.";
    return;
  }

  const bank = banks[course];
  const label = course.toUpperCase();
  training.querySelector("#exam-test-title").textContent = `${label} practice test`;
  training.querySelector(".exam-back").href = `exam-training.html?course=${course}`;
  if (!bank.questions.length && !bank.templates.length) {
    status.textContent = `No ${label} questions have been added yet.`;
    return;
  }

  const form = training.querySelector(".exam-question");
  const progress = form.querySelector(".exam-progress");
  const prompt = form.querySelector(".exam-prompt");
  const responseLabel = form.querySelector(".exam-response-label");
  const response = form.querySelector("textarea");
  const next = form.querySelector(".exam-next");
  const end = form.querySelector(".exam-end");
  const results = training.querySelector(".exam-results");
  const review = results.querySelector(".exam-review");
  const template = training.querySelector("#exam-review-template");
  const key = progressKey(course);
  let round = [];
  let responses = [];

  function saveProgress() {
    try {
      window.sessionStorage.setItem(key, JSON.stringify({ round, responses, draft: response.value }));
    } catch {
      // Practice still works when the browser cannot save to session storage.
    }
  }

  function showQuestion(focus = true, draft) {
    const index = responses.length;
    const question = round[index];
    const last = index === round.length - 1;
    const java = question.type === "java";
    progress.textContent = `Question ${index + 1} of ${round.length}`;
    prompt.textContent = question.prompt;
    showQuestionMaterials(form, question);
    responseLabel.textContent = java ? "Your Java code" : "Your answer";
    response.classList.toggle("exam-code-editor", java);
    response.spellcheck = !java;
    response.autocapitalize = java ? "off" : "sentences";
    response.wrap = java ? "off" : "soft";
    response.value = draft ?? (java ? question.starterCode ?? "" : "");
    next.textContent = last ? "Finish test" : "Next question";
    end.hidden = last;
    saveProgress();
    if (focus) prompt.focus();
  }

  function startTest(focus, saved) {
    round = saved?.round ?? createPracticeRound(bank);
    responses = saved?.responses ?? [];
    status.hidden = true;
    results.hidden = true;
    review.replaceChildren();
    form.hidden = false;
    showQuestion(focus, saved?.draft);
  }

  function finishTest() {
    for (const [index, question] of round.entries()) {
      const item = template.content.firstElementChild.cloneNode(true);
      item.querySelector(".exam-prompt").textContent = question.prompt;
      showQuestionMaterials(item, question);
      if (question.type === "java") {
        item.classList.add("exam-java-review");
        item.querySelector(".exam-response-label").textContent = "Your Java code";
        item.querySelector(".exam-model-label").textContent = "Model solution";
      }
      const submitted = responses[index];
      item.querySelector(".exam-submitted").textContent = submitted?.trim() ? submitted : "No answer provided.";
      item.querySelector(".exam-solution").textContent = question.answer;
      const explanation = item.querySelector(".exam-explanation");
      explanation.hidden = !question.explanation;
      explanation.textContent = question.explanation ?? "";
      review.append(item);
    }
    form.hidden = true;
    results.hidden = false;
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // The review can still be used if session storage is unavailable.
    }
    results.querySelector("#exam-results-title").focus();
  }

  response.addEventListener("input", saveProgress);
  form.addEventListener("submit", event => {
    event.preventDefault();
    responses.push(response.value);
    if (responses.length === round.length) finishTest();
    else showQuestion();
  });
  end.addEventListener("click", () => {
    responses.push(response.value);
    finishTest();
  });
  results.querySelector(".exam-restart").addEventListener("click", () => startTest(true));
  startTest(false, readProgress(key));
}

export function initializeExamTraining(training, course) {
  if (initialized.has(training)) return;
  initialized.add(training);
  if (training.dataset.examPage === "courses") initializeCoursePicker(training, course);
  else initializeTest(training, course);
}
