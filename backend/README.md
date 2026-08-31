# Real-time Coding Stats & Developer Metrics API

A fast Node.js/Express service that aggregates live developer stats from:
- **GitHub**: Repos, stars, forks, languages, followers, and profile metrics
- **LeetCode**: Problem solving statistics (Easy, Medium, Hard breakdown), ranking, contest rating
- **HackerRank**: Badges, stars, skills, and scores
- **Codeforces**: Global contest rating, rank, and contribution

## Getting Started

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Usernames
Edit `.env` or pass query parameters directly:
```env
PORT=5000
DEFAULT_GITHUB_USER=DAX1208
DEFAULT_LEETCODE_USER=dax_1208
DEFAULT_HACKERRANK_USER=24IT007
DEFAULT_CODEFORCES_USER=
```

### 3. Run Server
```bash
# Production start
npm start

# Development mode (auto-reload on save)
npm run dev
```

Server runs on: `http://localhost:5000`

## API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | `GET` | Health check & uptime |
| `/api/stats/all` | `GET` | Aggregated stats for all platforms (accepts query parameters) |
| `/api/github/:username` | `GET` | Detailed GitHub profile, repos & star counts |
| `/api/leetcode/:username` | `GET` | LeetCode problem difficulty counts & contest rank |
| `/api/hackerrank/:username` | `GET` | HackerRank badges, stars & domains |
| `/api/codeforces/:username` | `GET` | Codeforces rating, max rating & rank |

### Querying Unified Endpoint
```http
GET /api/stats/all?github=harsh&leetcode=harsh&codeforces=harsh
```
All endpoints include a 5-minute cache (`node-cache`) to protect against platform rate limiting.
