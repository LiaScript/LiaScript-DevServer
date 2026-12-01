# LiaScript-DevServer

This project is intended to support the development of interactive courses with
[LiaScript](https://LiaScript.github.io). This projects implements a development
server that can be used locally to preview courses within the browser.

## Which package do I need?

| Package                                                                    | Command                     | For                                                                                                            |
| -------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [@liascript/devserver](https://www.npmjs.com/package/@liascript/devserver) | `liascript-devserver`, `liadev` | Previewing a course on your own computer with live reload. No AI.                                          |
| [@liascript/mcp](https://www.npmjs.com/package/@liascript/mcp)             | `liascript-mcp`, `liamcp`   | **You and one AI agent**: the agent runs on your computer and talks to you in a chat over the course.          |
| [@liascript/lms](https://www.npmjs.com/package/@liascript/lms)             | `liascript-lms`, `lialms`   | **A whole class**: one computer serves many learners and authors, each with a login and an agent of their own. |

All three can do everything the one above them does. This README is about the
first one; the others describe themselves on their npm pages.

## Install

You can directly download the latest version for your system from the assets:

https://github.com/LiaScript/LiaScript-DevServer/releases/

or install it via the NodeJS package manager `npm` ...

### NodeJS

If you haven't installed it yet, you will have to install NodeJS for your
system. This is the actual runtime environment for your local server and also
contains the package manager that we will need for installing the
[LiaScript-DevServer](https://www.npmjs.com/package/@liascript/devserver).

https://nodejs.org/en/download/

### LiaScript-DevServer

Open the terminal on your system and type the following command.

```bash
npm install -g @liascript/devserver
```

This will automatically install all dependencies and the devServer as well ...

> **Note:** On Windows you open a terminal by typing `cmd` into the program
> search or you can also use the Powershell.

## Usage

You can run the devServer by typing `liascript-devserver` or the short-cut
`liadev` into your terminal. The following command will print out some help
information on command-line parameters that you can use:

```bash
liascript-devserver --help
```

```text
 _     _       ____            _       _
| |   (_) __ _/ ___|  ___ _ __(_)_ __ | |_
| |   | |/ _` \___ \ / __| '__| | '_ \| __|
| |___| | (_| |___) | (__| |  | | |_) | |_
|_____|_|\__,_|____/ \___|_|  |_| .__/ \__|
                                |_|

-h  --help       show this help
-v  --version    show version information
-i  --input      input README.md file or folder (default: .)
-n  --hostname   hostname of your server (default: localhost)
-p  --port       used port number (default: 3000)
-l  --live       do live reload on file change
-o  --open       open in default browser
-t  --test       test online on https://LiaScript.github.io

-r  --responsiveVoice  add optional responsiveVoice support,
                       or pass your own responsiveVoice key.
                       Adding this feature might slow down
                       the reloading speed.
                       For more information visit:
```

> **Note:** `-h` or `--help` will only print out the help, all other parameters
> are ignored.

### `--version`

Use this to identify the current version, but you can alternatively also use the
shortcut `-v`:

```bash
liascript-devserver --version
```

At the moment this should give the following results. Since LiaScript gets
updated separately, we use two different version, one for the devServer and one
for LiaScript.

```text
DevServer: 1.5.0
LiaScript: 2.7.0
```

### `--input`

If you run the command `liascript-devserver` without any commands, the server
will run from your current directory and give you the following output.

```text
$ liascript-devserver

 _     _       ____            _       _
| |   (_) __ _/ ___|  ___ _ __(_)_ __ | |_
| |   | |/ _  \___ \ / __| '__| | '_ \| __|
| |___| | (_| |___) | (__| |  | | |_) | |_
|_____|_|\__,_|____/ \___|_|  |_| .__/ \__|
                                |_|

📡 starting server
   - local:           http://localhost:3000
   - on your network: http://192.168.2.114:3000
✨ hit Ctrl-c to close the server
```

The server starts locally on port 3000, thus, if you open your browser and type
in the URL http://localhost:3000 you should see a similar image

![navigation-preview](pics/navigation.gif)

However, if you add the `--input` parameter (shortcut `-i`) and pass it another
folder, this will be used as the root folder for the subsequent navigation.

```bash
liascript-devserver --input ../LiaBooks
```

But you can also refer to a specific Markdown file, in this case, the course
will be rendered immediately by the LiaScript interpreter, if you open the
following link in your browser.

```bash
liascript-devserver --input ../LiaBooks/docs/README.md

...
📡 starting server
   - local:           http://localhost:3000/view?http://localhost:3000/README.md
   - on your network: http://192.168.2.114:3000/view?http://192.168.2.114:3000/README.md
✨ hit Ctrl-c to close the server
```

![preview](pics/preview.gif)

The bar above the course does not cover anything of it:

- It shows the way back to the start of the course (the house), the folders of
  the current file as links to their files, and **Devices**, which folds out a
  preview on phones, tablets, monitors and beamers.
- It stays when you open a folder, an image or a PDF of the project. **Devices**
  is only for courses.
- Links of a course to other files of the project, such as a PDF or an image,
  open below the bar, the back button leads back to the course. `Ctrl` + click
  (`Cmd` + click) opens them in a new tab. Links to HTML pages, other courses
  and websites work as before.
- `/liascript/index.html?http://localhost:3000/README.md` shows the same course
  without the bar, for example to embed it.
- `Ctrl+P` (`Cmd+P`) prints the course. The print command in the menu of the
  browser prints only the visible part, use the address without the bar for it.
- In Firefox, the back button can leave the course after a reload (`F5`) instead
  of going to the previous slide.
- The former address of the device preview, `/device?…`, still works and opens
  the course with the devices folded out.

### `--open`

**If you want to open the preview immediately, then use this parameter.** It
will open your default browser with the displayed URL automatically.

```bash
liascript-devserver --open -i ../LiaBooks
```

### `--live`

Use this parameter if you want to have live updates. The server will monitor
file changes within the defined folder. When you type and save your document, a
reload will be automatically triggered. If you prefer to reload your changes
manually via pressing `F5` do not use this option.

```bash
liascript-devserver --live -o -i ../LiaBooks/docs/README.md
```

![live-update](pics/live-update.gif)

### `--port`

It is only possible to run on devServer at a given port-number, thereby 3000 is
used as the default value. If you want to start multiple servers on different
folders or the port-number is already occupied by another process or server,
this will will be shown by the following error message:

```bash
liascript-devserver -o -i ../LiaBooks

...
📡 starting server
   - local:           http://localhost:3000/view?http://localhost:3000/README.md
   - on your network: http://192.168.2.114:3000/view?http://192.168.2.114:3000/README.md
✨ hit Ctrl-c to close the server
🚨 error => listen EADDRINUSE: address already in use :::3000
```

However, by using `--port 3001` or `-p 3001` you can redefine this number and
run different servers separately:

```bash
liascript-devserver --port 3001 -o -i ../LiaBooks

...
📡 starting server
   - local:           http://localhost:3001/view?http://localhost:3001/README.md
   - on your network: http://192.168.2.114:3001/view?http://192.168.2.114:3001/README.md
✨ hit Ctrl-c to close the server
```

### `--hostname`

The name the server puts into the addresses it prints, `localhost` by default
(shortcut `-n`). Use it when the course should be reached under another name,
for example the name of your computer in the network:

```bash
liascript-devserver --hostname my-laptop.local -i ../LiaBooks
```

### `--test`

Since we are using a local devServer, it is also possible to test your courses
online on the LiaScript project website: https://LiaScript.github.io

See how the URL changes by setting the parameter `--test`:

```bash
liascript-devserver --test -o -i ../LiaBooks/docs/README.md

...
📡 starting server
   - local:           https://LiaScript.github.io/course/?http://localhost:3000/README.md
   - on your network: https://LiaScript.github.io/course/?http://192.168.2.114:3000/README.md
✨ hit Ctrl-c to close the server
```

> **Note:** Live reload with `--live` will not work in this mode, since the
> server is only used to serve local data and not the LiaScript website.
> Additionally you will have to remove the courses manually from the index.

### `--responsiveVoice`

Automated Text2Speech is **Not** enabled by default, since it reduces the reload
speed. But you can add this support by add this parameter, in this case the
LiaScript project key is automatically injected. However, you can also pass your
own key from your own project/website like this:

```bash
$ liascript-devserver --responsiveVoice YOURKEY -i ../LiaBooks
```
