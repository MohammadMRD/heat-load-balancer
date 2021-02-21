const express = require('express')
const uuid = require('uuid')
const spawn = require('await-spawn')
const HAConfig = require('haproxy-config')

const haproxy = new HAConfig('/etc/haproxy/haproxy.cfg')
// Global
haproxy.addSection('global')
haproxy.global.addConfig('#debug')

// Defaults
haproxy.addSection('defaults')
haproxy.defaults.addConfig('mode', 'http')
haproxy.defaults.addConfig('timeout connect', '5000ms')
haproxy.defaults.addConfig('timeout client', '50000ms')
haproxy.defaults.addConfig('timeout server', '50000ms')

// Frontend
haproxy.addSection('frontend', 'lb-front')
haproxy.frontends[0].addConfig('mode', 'http')
haproxy.frontends[0].addConfig('bind', '*:8080')
haproxy.frontends[0].addConfig('default_backend', 'members')

// Backend
haproxy.addSection('backend', 'members')
haproxy.backends[0].addConfig('mode', 'http')
haproxy.backends[0].addConfig('balance', 'roundrobin')
haproxy.backends[0].addConfig('option', 'httpchk')

haproxy.saveConfig(async err => {
  if (err) throw err

  try {
    await spawn('systemctl', ['restart', 'haproxy'])
  } catch (error) {
    // Handle error
  }
})

function getMemberRoutes() {
  const router = express.Router()

  router.post('/member', addMember)
  router.delete('/member', deleteMember)

  return router
}

async function addMember(req, res) {
  const { addr } = req.query
  const name = uuid.v4()
  let servers = haproxy.backends[0].server
  const newServer = `${name} ${addr} check`
  let changed = false

  if (!servers) {
    servers = newServer
    changed = true
  } else if (typeof servers === 'string' && !servers.includes(addr)) {
    servers = [servers, newServer]
    changed = true
  } else if (Array.isArray(servers) && !servers.find(srv => !srv.includes(addr))) {
    changed = true
    servers.push(newServer)
  }

  if (changed) {
    haproxy.backends[0].server = servers

    try {
      haproxy.saveConfig(async (err) => {
        if (err) console.log(err)
        try {
          await spawn('systemctl', ['restart', 'haproxy'])
        } catch (error) {
          res.status(500).send()
        }
        res.send()
      })
    } catch (error) {
      console.dir(error)
    }
  } else {
    res.send()
  }
}

async function deleteMember(req, res) {
  const { addr } = req.query
  const servers = haproxy.backends[0].server
  let changed = false

  if (servers && typeof servers === 'string') {
    delete haproxy.backends[0].server
    changed = true
  } else if (Array.isArray(servers) && servers.find(srv => !srv.includes(addr))) {
    haproxy.backends[0].server = haproxy.backends[0].server.filter(serv => !serv.includes(addr))
    changed = true
  }

  if (changed) {
    haproxy.saveConfig(async (err) => {
      if (err) throw err
      await spawn('service', ['haproxy', 'restart'])
      console.log(haproxy.backends[0].server)
      res.send()
    })
  } else {
    res.send()
  }
}

module.exports = { getMemberRoutes }
