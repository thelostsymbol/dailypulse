// ─────────────────────────────────────────────────────────────
// Daily Pulse — source list
// Add / remove feeds freely. A failing feed never breaks the build;
// its status is written to public/sources-status.json.
//
// type: 'rss'      → any RSS / Atom feed
//       'gnews'    → Google News search (aggregates 100s of publishers,
//                    used for cross-source verification)
//       'arxiv'    → arXiv API query (research preprints)
//       'openalex' → OpenAlex API search (peer-reviewed journals)
// ─────────────────────────────────────────────────────────────

export const CATEGORIES = {
  tech:        { label: 'Tech Launches',   icon: '📱' },
  startups:    { label: 'Startups',        icon: '🚀' },
  ai:          { label: 'AI',              icon: '🧠' },
  robotics:    { label: 'Robotics',        icon: '🤖' },
  automation:  { label: 'Industrial Automation', icon: '🏭' },
  sensors:     { label: 'Sensors',         icon: '📡' },
  metallurgy:  { label: 'Metallurgy & Copper', icon: '🔥' },
  mining:      { label: 'Metals & Mining', icon: '⛏️' },
  miningstart: { label: 'Mining Startups', icon: '💎' },
  markets:     { label: 'Share Market',    icon: '📈' },
  economy:     { label: 'Economics',       icon: '💰' },
  geopolitics: { label: 'Geopolitics',     icon: '🌍' },
  sports:      { label: 'Sports',          icon: '🏏' },
  bollywood:   { label: 'Bollywood',       icon: '🎬' },
  hollywood:   { label: 'Hollywood',       icon: '🎥' },
  shows:       { label: 'Shows & Series',  icon: '📺' },
  bizarre:     { label: 'Bizarre & Interesting', icon: '🛸' },
};

const gn = (cat, q) => ({ cat, type: 'gnews', id: `gn:${cat}:${q}`, q });
const rss = (cat, name, url) => ({ cat, type: 'rss', id: `rss:${name}`, name, url });
const arxiv = (cat, query, max = 30) => ({ cat, type: 'arxiv', id: `arxiv:${cat}:${query}`, query, max });
const oa = (cat, search, max = 20) => ({ cat, type: 'openalex', id: `oa:${search}`, search, max });

export const SOURCES = [
  // ── Tech launches
  rss('tech', 'The Verge', 'https://www.theverge.com/rss/index.xml'),
  rss('tech', 'Engadget', 'https://www.engadget.com/rss.xml'),
  rss('tech', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/technology-lab'),
  rss('tech', 'TechCrunch', 'https://techcrunch.com/feed/'),
  gn('tech', 'new technology launch'),
  gn('tech', 'smartphone OR gadget launch India'),

  // ── Startups
  rss('startups', 'TechCrunch Startups', 'https://techcrunch.com/category/startups/feed/'),
  rss('startups', 'Inc42', 'https://inc42.com/feed/'),
  rss('startups', 'YourStory', 'https://yourstory.com/feed'),
  gn('startups', 'startup raises funding'),
  gn('startups', 'Indian startup funding round'),

  // ── AI (papers + news)
  arxiv('ai', 'cat:cs.AI OR cat:cs.LG OR cat:cs.CL', 40),
  gn('ai', 'artificial intelligence model launch'),
  gn('ai', 'AI research breakthrough'),

  // ── Robotics
  arxiv('robotics', 'cat:cs.RO', 25),
  gn('robotics', 'robotics humanoid robot'),

  // ── Industrial automation
  arxiv('automation', 'cat:eess.SY AND (abs:industrial OR abs:manufacturing OR abs:process)', 20),
  gn('automation', 'industrial automation'),
  gn('automation', 'smart factory OR industry 4.0'),

  // ── Sensors
  arxiv('sensors', 'abs:sensor AND (cat:eess.SP OR cat:physics.ins-det OR cat:physics.app-ph)', 20),
  gn('sensors', 'new sensor technology'),

  // ── Metallurgy — copper & precious metals (journals + preprints + news)
  oa('metallurgy', 'copper smelting'),
  oa('metallurgy', 'copper electrorefining'),
  oa('metallurgy', 'copper electrowinning'),
  oa('metallurgy', 'anode slime precious metals recovery'),
  oa('metallurgy', 'flash smelting converter slag'),
  oa('metallurgy', 'gold silver refining'),
  oa('metallurgy', 'platinum group metals recovery'),
  oa('metallurgy', 'copper hydrometallurgy leaching'),
  arxiv('metallurgy', 'cat:cond-mat.mtrl-sci AND (abs:copper OR abs:metallurgy OR abs:alloy)', 15),
  gn('metallurgy', 'copper smelter OR copper refinery'),
  gn('metallurgy', 'precious metals refinery'),

  // ── Metals & mining news
  rss('mining', 'MINING.COM', 'https://www.mining.com/feed/'),
  rss('mining', 'Mining Technology', 'https://www.mining-technology.com/feed/'),
  gn('mining', 'copper price LME'),
  gn('mining', 'mining industry'),
  gn('mining', 'gold silver price'),
  gn('mining', 'Vedanta OR Hindalco OR "Hindustan Copper" OR "Adani copper"'),
  gn('mining', 'critical minerals'),

  // ── Mining & metals startups
  gn('miningstart', 'mining startup funding'),
  gn('miningstart', 'mining technology startup'),
  gn('miningstart', 'metals recycling startup'),

  // ── Share market
  rss('markets', 'Mint Markets', 'https://www.livemint.com/rss/markets'),
  rss('markets', 'ET Markets', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms'),
  rss('markets', 'Moneycontrol', 'https://www.moneycontrol.com/rss/marketreports.xml'),
  gn('markets', 'Sensex Nifty today'),
  gn('markets', 'Wall Street stocks'),

  // ── Economics
  rss('economy', 'Mint Economy', 'https://www.livemint.com/rss/economy'),
  rss('economy', 'ET Economy', 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms'),
  gn('economy', 'Indian economy RBI'),
  gn('economy', 'global economy inflation'),

  // ── Geopolitics
  rss('geopolitics', 'BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'),
  rss('geopolitics', 'Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'),
  rss('geopolitics', 'The Hindu World', 'https://www.thehindu.com/news/international/feeder/default.rss'),
  gn('geopolitics', 'geopolitics'),
  gn('geopolitics', 'India foreign policy'),

  // ── Sports
  rss('sports', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml'),
  rss('sports', 'ESPNcricinfo', 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml'),
  gn('sports', 'cricket'),
  gn('sports', 'football Premier League OR Champions League'),
  gn('sports', 'Formula 1'),

  // ── Bollywood
  rss('bollywood', 'Bollywood Hungama', 'https://www.bollywoodhungama.com/rss/news.xml'),
  rss('bollywood', 'HT Bollywood', 'https://www.hindustantimes.com/feeds/rss/entertainment/bollywood/rssfeed.xml'),
  gn('bollywood', 'Bollywood'),

  // ── Hollywood
  rss('hollywood', 'Variety', 'https://variety.com/feed/'),
  rss('hollywood', 'Hollywood Reporter', 'https://www.hollywoodreporter.com/feed/'),
  rss('hollywood', 'Deadline', 'https://deadline.com/feed/'),
  gn('hollywood', 'Hollywood'),

  // ── New shows & series
  rss('shows', 'Variety TV', 'https://variety.com/v/tv/feed/'),
  gn('shows', 'new web series OTT release this week'),
  gn('shows', 'Netflix OR Prime Video OR "Disney+" new series'),

  // ── Bizarre & interesting
  rss('bizarre', 'UPI Odd News', 'https://rss.upi.com/news/odd_news.rss'),
  rss('bizarre', 'Oddity Central', 'https://www.odditycentral.com/feed'),
  gn('bizarre', 'bizarre OR weird news'),
  gn('bizarre', 'scientists discover strange'),
];
