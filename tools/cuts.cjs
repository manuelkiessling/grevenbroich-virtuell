// Triangulate the noded cut lines without letting a face cross a paper edge.
const fs = require('node:fs')
const triangulate = require('cdt2d')
const { points, edges } = JSON.parse(fs.readFileSync(0, 'utf8'))
process.stdout.write(JSON.stringify(triangulate(points, edges)))
