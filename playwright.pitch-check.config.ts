import config from './playwright.config'
const baseURL = 'http://127.0.0.1:4397'
export default {
  ...config,
  use: { ...config.use, baseURL },
  reporter: 'list',
  webServer: {
    command: 'python -m http.server 4397 --bind 127.0.0.1 --directory dist/client',
    url: baseURL + '/en/climbing-guide/',
    stdout: 'ignore',
    stderr: 'ignore',
  },
}
