import { createApp } from 'vue';
import pinia from './store';
import { useThemeStore } from './store/theme';
import App from './App.vue';
import router from './router';
import { setupHttpClient } from './api/http';
import { setupSSEClient } from './api/sse';

import 'normalize.css';
import 'uno.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import './assets/styles/index.scss';

const app = createApp(App);

app.use(pinia);
useThemeStore(pinia).initTheme();
app.use(router);
setupHttpClient();
setupSSEClient();

app.mount('#app');
