import { api, ApiError, toast, setFieldErrors, showFormError } from './api.js';

const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const errorBox = document.getElementById('auth-error');
const tabLogin = document.getElementById('tab-login');
const tabSignup = document.getElementById('tab-signup');
const title = document.getElementById('auth-title');
const sub = document.getElementById('auth-sub');

function selectTab(mode) {
  const isLogin = mode === 'login';
  loginForm.hidden = !isLogin;
  signupForm.hidden = isLogin;
  tabLogin.classList.toggle('is-active', isLogin);
  tabSignup.classList.toggle('is-active', !isLogin);
  tabLogin.setAttribute('aria-selected', String(isLogin));
  tabSignup.setAttribute('aria-selected', String(!isLogin));
  title.textContent = isLogin ? 'Welcome back' : 'Create your account';
  sub.textContent = isLogin ? 'Sign in to open your documents.' : 'It takes a moment, and your documents stay yours.';
  showFormError(errorBox, '');
}

tabLogin.addEventListener('click', () => selectTab('login'));
tabSignup.addEventListener('click', () => selectTab('signup'));

async function submit(form, path, button) {
  showFormError(errorBox, '');
  setFieldErrors(form, null);
  const data = Object.fromEntries(new FormData(form).entries());
  button.disabled = true;
  const label = button.textContent;
  button.textContent = 'Please wait…';
  try {
    await api(path, { method: 'POST', body: data });
    window.location.replace('/app.html');
  } catch (error) {
    if (error instanceof ApiError) {
      showFormError(errorBox, error.message);
      setFieldErrors(form, error.fields);
    } else {
      showFormError(errorBox, 'Could not reach the server. Check your connection and try again.');
    }
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(loginForm, '/auth/login', document.getElementById('login-submit'));
});
signupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  submit(signupForm, '/auth/signup', document.getElementById('signup-submit'));
});

api('/auth/me')
  .then(({ user }) => {
    if (user) window.location.replace('/app.html');
  })
  .catch(() => { /* stay on the page */ });

if (new URLSearchParams(window.location.search).has('signedout')) {
  toast('You are signed out.');
}
