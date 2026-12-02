// Live reload (--live): the server sends 'reload' over a WebSocket on its own
// port. A closed socket, also a restarted server, reloads the page as soon as
// it opens again; the page that is left reloads nothing.
;(function () {
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host
  let lost = false
  let leaving = false
  addEventListener('beforeunload', () => (leaving = true))

  function connect() {
    const socket = new WebSocket(url)
    socket.onopen = () => lost && !leaving && location.reload()
    socket.onmessage = (e) => e.data === 'reload' && socket.close()
    socket.onclose = () => {
      lost = true
      setTimeout(connect, 250)
    }
  }
  addEventListener('load', () => setTimeout(connect, 250))
})()
