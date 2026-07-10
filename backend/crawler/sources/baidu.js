const { fetchHTML, cheerio, extractTags, detectType, extractLocation, extractInvestment, extractScale, sleep } = require('../crawlerBase')

async function crawlBaiduSearch(keyword, maxPages = 3) {
  const results = []
  console.log(`开始使用百度搜索 - 关键词: ${keyword}`)

  for (let page = 0; page < maxPages; page++) {
    try {
      const url = `https://www.baidu.com/s?wd=${encodeURIComponent(keyword + ' 水处理项目 招标')}&pn=${page * 10}`
      
      const html = await fetchHTML(url, {
        headers: {
          'Referer': 'https://www.baidu.com/',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      })

      if (!html) {
        console.log(`  第 ${page + 1} 页抓取失败`)
        continue
      }

      const $ = cheerio.load(html)
      const items = $('.result, .c-container')

      if (items.length === 0) {
        console.log(`  第 ${page + 1} 页无数据`)
        break
      }

      for (let i = 0; i < Math.min(items.length, 10); i++) {
        const item = $(items[i])
        const titleEl = item.find('h3 a').first() || item.find('.t a').first()
        const title = titleEl.text().trim()
        const link = titleEl.attr('href')

        if (!title || !link || title.length < 8) continue

        let fullUrl = link
        
        if (link.startsWith('/link?url=')) {
          fullUrl = decodeURIComponent(link.replace('/link?url=', ''))
        } else if (link.startsWith('//')) {
          fullUrl = 'http:' + link
        } else if (!link.startsWith('http')) {
          fullUrl = 'https://www.baidu.com' + link
        }

        const project = {
          title: title,
          sourceUrl: fullUrl,
          source: '百度搜索',
          publishDate: null
        }

        results.push(project)
      }

      console.log(`  第 ${page + 1} 页完成: 当前累计 ${results.length} 条`)
      await sleep(3000 + Math.random() * 2000)
    } catch (e) {
      console.error(`  第 ${page + 1} 页出错:`, e.message)
      break
    }
  }

  console.log(`百度搜索 - 共获取 ${results.length} 条`)
  return results
}

async function crawlDetail(url) {
  try {
    const html = await fetchHTML(url)
    if (!html) return null

    const $ = cheerio.load(html)
    const content = $('.detail-content, .content, .article-content, .news-content').text().trim()

    return {
      content: content,
      html: html
    }
  } catch (e) {
    console.error('详情页抓取失败:', e.message)
    return null
  }
}

module.exports = {
  crawlBaiduSearch,
  crawlDetail
}
