const { app, BrowserWindow } = require('electron')

app.commandLine.appendSwitch('remote-debugging-port', '9333')
app.commandLine.appendSwitch('disable-http-cache')

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1680,
    height: 1050,
    backgroundColor: '#0b0d12',
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  })
  win.loadURL('https://spritework.otservers.online/')
})
