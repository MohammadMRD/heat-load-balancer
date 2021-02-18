const express = require('express')
const { getMemberRoutes } = require('./member')

function getRoutes() {
  const router = express.Router()

  // Add routes here
  router.use('', getMemberRoutes())

  return router
}

module.exports = { getRoutes }
