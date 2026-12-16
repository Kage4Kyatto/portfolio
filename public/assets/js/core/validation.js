// Updated 2026-07-07
const VALIDATION_RULES = {
  name: {
    required: true,
    maxLength: 120,
    message: "Enter a name of up to 120 characters."
  },
  email: {
    required: true,
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    message: "Please enter a valid email address."
  },
  subject: {
    required: true,
    minLength: 3,
    maxLength: 200,
    message: "Subject must be 3-200 characters."
  },
  message: {
    required: true,
    minLength: 5,
    maxLength: 5000,
    message: "Message must be 5-5000 characters."
  }
};

const validateField = (name, value) => {
  const rules = VALIDATION_RULES[name];
  if (!rules) return { valid: true };

  const trimmed = String(value || "").trim();
  const message = window.portfolioLocaleData?.dictionary?.[`contact_validation_${name}`] || rules.message;

  if (rules.required && !trimmed) {
    return { valid: false, message };
  }

  if (rules.minLength && trimmed.length < rules.minLength) {
    return { valid: false, message };
  }

  if (rules.maxLength && trimmed.length > rules.maxLength) {
    return { valid: false, message };
  }

  if (rules.pattern && !rules.pattern.test(trimmed)) {
    return { valid: false, message };
  }

  return { valid: true };
};

const validateForm = (formData) => {
  const errors = {};

  for (const [name, value] of Object.entries(formData)) {
    const result = validateField(name, value);
    if (!result.valid) {
      errors[name] = result.message;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
};

const showFieldError = (inputElement, message) => {
  const container = inputElement.closest(".form-field") || inputElement.parentElement;
  let errorEl = container.querySelector(".field-error");

  if (!errorEl) {
    errorEl = document.createElement("span");
    errorEl.className = "field-error";
    errorEl.id = `${inputElement.id}-error`;
    container.appendChild(errorEl);
  }

  errorEl.textContent = message;
  const descriptions = (inputElement.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  if (!descriptions.includes(errorEl.id)) {
    descriptions.push(errorEl.id);
  }
  inputElement.setAttribute("aria-describedby", descriptions.join(" "));
  inputElement.setAttribute("aria-invalid", "true");
  inputElement.classList.add("input-error");
};

const clearFieldError = (inputElement) => {
  const container = inputElement.closest(".form-field") || inputElement.parentElement;
  const errorEl = container.querySelector(".field-error");

  if (errorEl) {
    const descriptions = (inputElement.getAttribute("aria-describedby") || "")
      .split(/\s+/).filter((id) => id && id !== errorEl.id);
    if (descriptions.length) {
      inputElement.setAttribute("aria-describedby", descriptions.join(" "));
    } else {
      inputElement.removeAttribute("aria-describedby");
    }
    errorEl.remove();
  }

  inputElement.setAttribute("aria-invalid", "false");
  inputElement.classList.remove("input-error");
};

const setupLiveValidation = (formElement) => {
  const inputs = formElement.querySelectorAll("input, textarea");

  inputs.forEach((input) => {
    input.addEventListener("blur", () => {
      const result = validateField(input.name, input.value);
      if (!result.valid) {
        showFieldError(input, result.message);
      } else {
        clearFieldError(input);
      }
    });

    input.addEventListener("input", () => {
      const result = validateField(input.name, input.value);
      if (result.valid) {
        clearFieldError(input);
      }
    });
  });

  window.addEventListener("portfolio:locale-changed", () => {
    formElement.querySelectorAll('[aria-invalid="true"]').forEach((input) => {
      const result = validateField(input.name, input.value);
      if (!result.valid) {
        showFieldError(input, result.message);
      }
    });
  });
};

window.validation = {
  validateField,
  validateForm,
  showFieldError,
  clearFieldError,
  setupLiveValidation
};

