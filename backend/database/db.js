const path = require('path')
const fs = require('fs')
const sqlite3 = require('sqlite3').verbose()
const { open } = require('sqlite')

let db = null

// Render 部署时使用 /data 持久化磁盘，本地使用项目目录
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'water_projects.db')

async function initDatabase() {
  const dataDir = path.dirname(DB_PATH)
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true })
    }
  } catch (e) {
    // Render 免费版无持久化磁盘，回退到 /tmp 目录
    console.warn('无法创建数据目录，使用 /tmp 作为回退:', e.message)
    const fallbackPath = '/tmp/water_projects.db'
    db = await open({
      filename: fallbackPath,
      driver: sqlite3.Database
    })
    await createTables()
    console.log('数据库初始化完成 (回退模式: /tmp)')
    return db
  }

  db = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  })

  await createTables()
  console.log('数据库初始化完成')
  return db
}

async function createTables() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      type TEXT DEFAULT 'municipal',
      type_name TEXT DEFAULT '市政污水',
      location TEXT,
      scale TEXT,
      investment TEXT,
      company TEXT,
      publish_date TEXT,
      source TEXT,
      source_url TEXT UNIQUE,
      tech_params TEXT,
      process_flow TEXT,
      contact_info TEXT,
      tags TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.exec(`
    CREATE TABLE IF NOT EXISTS project_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER,
      tag TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `)

  await db.exec(`
    CREATE TABLE IF NOT EXISTS crawl_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT,
      keyword TEXT,
      total_count INTEGER DEFAULT 0,
      new_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'success',
      error_message TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.exec('CREATE INDEX IF NOT EXISTS idx_projects_title ON projects(title)')
  await db.exec('CREATE INDEX IF NOT EXISTS idx_projects_type ON projects(type)')
  await db.exec('CREATE INDEX IF NOT EXISTS idx_projects_publish_date ON projects(publish_date)')
  await db.exec('CREATE INDEX IF NOT EXISTS idx_project_tags_tag ON project_tags(tag)')
}

async function insertProject(project) {
  try {
    const techParams = project.techParams ? JSON.stringify(project.techParams) : null
    const processFlow = project.process ? JSON.stringify(project.process) : null
    const contactInfo = project.contact ? JSON.stringify(project.contact) : null
    const tags = project.tags ? JSON.stringify(project.tags) : null

    const result = await db.run(
      `INSERT OR IGNORE INTO projects 
       (title, description, type, type_name, location, scale, investment, 
        company, publish_date, source, source_url, tech_params, process_flow, contact_info, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        project.title,
        project.description || '',
        project.type || 'municipal',
        project.typeName || project.type_name || '市政污水',
        project.location || '',
        project.scale || '',
        project.investment || '',
        project.company || '',
        project.publishDate || project.publish_date || new Date().toISOString().split('T')[0],
        project.source || '',
        project.sourceUrl || project.source_url || '',
        techParams,
        processFlow,
        contactInfo,
        tags
      ]
    )

    if (result.lastID && project.tags && project.tags.length > 0) {
      for (const tag of project.tags) {
        await db.run(
          'INSERT INTO project_tags (project_id, tag) VALUES (?, ?)',
          [result.lastID, tag]
        )
      }
    }

    return result.lastID
  } catch (e) {
    console.error('插入项目失败:', e.message)
    return null
  }
}

async function searchProjects(params) {
  const keyword = params.keyword || ''
  const type = params.type || 'all'
  const startDate = params.startDate || ''
  const endDate = params.endDate || ''
  const page = params.page || 1
  const pageSize = params.pageSize || 10
  const offset = (page - 1) * pageSize

  let whereClauses = []
  let queryParams = []

  if (keyword) {
    whereClauses.push('(p.title LIKE ? OR p.tags LIKE ? OR p.location LIKE ? OR p.company LIKE ?)')
    const kw = '%' + keyword + '%'
    queryParams.push(kw, kw, kw, kw)
  }

  if (type !== 'all') {
    whereClauses.push('p.type = ?')
    queryParams.push(type)
  }

  if (startDate) {
    whereClauses.push('p.publish_date >= ?')
    queryParams.push(startDate)
  }

  if (endDate) {
    whereClauses.push('p.publish_date <= ?')
    queryParams.push(endDate)
  }

  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : ''

  const countResult = await db.get(
    `SELECT COUNT(*) as total FROM projects p ${whereSql}`,
    queryParams
  )

  const rows = await db.all(
    `SELECT p.* FROM projects p 
     ${whereSql}
     ORDER BY p.publish_date DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...queryParams, pageSize, offset]
  )

  const projects = rows.map(row => formatProject(row))

  return {
    projects: projects,
    total: countResult.total,
    page: page,
    pageSize: pageSize,
    totalPages: Math.ceil(countResult.total / pageSize)
  }
}

async function getProjectById(id) {
  const row = await db.get('SELECT * FROM projects WHERE id = ?', [id])
  if (!row) return null
  return formatProject(row)
}

async function getProjectStats() {
  const totalResult = await db.get('SELECT COUNT(*) as total FROM projects')
  const byTypeResult = await db.all(
    'SELECT type, COUNT(*) as count FROM projects GROUP BY type'
  )
  const latestResult = await db.get(
    'SELECT MAX(publish_date) as latest FROM projects'
  )

  return {
    total: totalResult.total,
    byType: byTypeResult.map(item => ({
      type: item.type,
      count: item.count
    })),
    latestDate: latestResult.latest || null
  }
}

async function getRecommendProjects(count) {
  const limit = count || 6
  const rows = await db.all(
    `SELECT * FROM projects 
     ORDER BY publish_date DESC, id DESC
     LIMIT ?`,
    [limit]
  )
  return rows.map(row => formatProject(row))
}

function formatProject(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    type: row.type,
    typeName: row.type_name,
    location: row.location || '',
    scale: row.scale || '',
    investment: row.investment || '',
    company: row.company || '',
    publishDate: row.publish_date,
    source: row.source || '',
    sourceUrl: row.source_url || '',
    techParams: row.tech_params ? safeParse(row.tech_params) : [],
    process: row.process_flow ? safeParse(row.process_flow) : [],
    contact: row.contact_info ? safeParse(row.contact_info) : {},
    tags: row.tags ? safeParse(row.tags) : []
  }
}

function safeParse(str) {
  try {
    return JSON.parse(str)
  } catch (e) {
    return null
  }
}

module.exports = {
  initDatabase,
  insertProject,
  searchProjects,
  getProjectById,
  getProjectStats,
  getRecommendProjects
}
