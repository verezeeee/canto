// Faz o papel de "outro programa" na conferência de foco.
const { app, BrowserWindow } = require('electron')
app.whenReady().then(() => new BrowserWindow({ width: 400, height: 300, title: 'Outro' }).loadURL('data:text/html,<input autofocus>'))
