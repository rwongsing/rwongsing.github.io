const contentDiv = document.getElementById('content');
const themeToggle = document.getElementById('theme-toggle');

// The Garden uses the same saved theme and light default.
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
}

window.addEventListener('pageshow', () => applyTheme(localStorage.getItem('theme') || 'light'));
applyTheme(localStorage.getItem('theme') || 'light');

themeToggle.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', theme);
    applyTheme(theme);
});

document.getElementById('year').textContent = new Date().getFullYear();
document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    contentDiv.focus();
    contentDiv.scrollIntoView();
});

window.addEventListener('hashchange', () => router(true));

async function router(moveFocus) {
    const hash = window.location.hash || '#home';
    const page = hash.split('/')[0];
    const previousFocus = document.activeElement;

    document.querySelectorAll('.nav-links a').forEach(link => {
        const isCurrent = link.getAttribute('href') === page;
        link.classList.toggle('active', isCurrent);
        if (isCurrent) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });

    window.scrollTo(0, 0);
    if (hash === '#home') renderHome();
    else if (hash === '#about') await renderAbout();
    else if (hash === '#favorites') renderFavorites();
    else if (hash === '#projects') await renderProjects();
    else if (page === '#sidequests') await renderSideQuests(hash);
    else if (hash.startsWith('#post/')) await renderPost(hash.slice(6));
    else renderNotFound();

    if ((window.location.hash || '#home') !== hash) return;
    const heading = contentDiv.querySelector('h1');
    if (heading) document.title = page === '#home' ? 'Robert Wong-Sing' : `${heading.textContent} | Robert Wong-Sing`;
    if (moveFocus && [previousFocus, document.body].includes(document.activeElement)) {
        const target = heading || contentDiv;
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
    }
}

// Data Fetching Utility
async function fetchJSON(path, options) {
    try {
        const response = await fetch(path, options);
        if (!response.ok) throw new Error(`Could not load ${path}`);
        return await response.json();
    } catch (err) {
        console.error(err);
        return null;
    }
}

let typeWriterInstance = 0;
const textList = [
    "Software Engineer",
    "Full Stack Developer",
    "Computer Scientist",
    "Video Game Enthusiast",
    "Amateur Photographer",
    "Knowledge Addict",
    "Spongebob Fanatic",
];
let currentStringIndex = 0;

async function typeWriterEffect(instance) {
    const element = document.getElementById("typewriter");
    if (!element || instance !== typeWriterInstance) return;

    const currentString = textList[currentStringIndex];
    const typingSpeed = 100;
    const eraseSpeed = 50;
    const delayBeforeTypingNext = 1000;

    async function type() {
        for (let i = 0; i <= currentString.length; i++) {
            if (instance !== typeWriterInstance || !document.getElementById("typewriter")) return;
            document.getElementById("typewriter").textContent = currentString.substring(0, i);
            await new Promise((resolve) => setTimeout(resolve, typingSpeed));
        }

        await new Promise((resolve) => setTimeout(resolve, delayBeforeTypingNext));

        for (let i = currentString.length; i >= 0; i--) {
            if (instance !== typeWriterInstance || !document.getElementById("typewriter")) return;
            document.getElementById("typewriter").textContent = currentString.substring(0, i);
            await new Promise((resolve) => setTimeout(resolve, eraseSpeed));
        }

        currentStringIndex = (currentStringIndex + 1) % textList.length;
        typeWriterEffect(instance);
    }

    type();
}

// === Render Functions ===

function renderHome() {
    typeWriterInstance++;
    const currentInstance = typeWriterInstance;

    contentDiv.innerHTML = `
        <div class="hero">
            <h1>Hello, I'm <span style="color:var(--text-color);">Robert</span>.</h1>
            <p class="subtitle">I'm a <span id="typewriter"></span><span class="blinking-cursor">|</span></p>
            <div style="margin-top: 2rem;">
                <a href="#about" style="text-decoration: underline; margin-right: 1.5rem;">More about me &rarr;</a>
                <a href="#favorites" style="text-decoration: underline;">View favorites &rarr;</a>
            </div>
        </div>
    `;

    // Start effect
    typeWriterEffect(currentInstance);
}

function renderFavorites() {
    contentDiv.innerHTML = `
        <section class="public-ratings" aria-labelledby="public-ratings-title">
            <h1 id="public-ratings-title">Favorites</h1>
            <div class="favorites-filter">
                <label for="favorites-type">My top 5 favorite</label>
                <span class="favorites-select">
                    <select id="favorites-type" aria-controls="favorites-list">
                        <option value="">things</option>
                        <option value="song">songs</option>
                        <option value="album">albums</option>
                        <option value="food">foods</option>
                        <option value="movie">movies</option>
                    </select>
                </span>
            </div>
            <p id="favorites-status" class="favorites-status" role="status"></p>
            <ol class="public-ratings-list" id="favorites-list" hidden></ol>
            <p><a href="https://rate-the-world.vercel.app/profiles/robert">View my full Rate the World profile</a></p>
        </section>
    `;

    const section = contentDiv.querySelector('.public-ratings');
    const picker = section.querySelector('select');
    let request;

    const updateRatings = () => {
        request?.abort();
        request = new AbortController();
        loadPublicRatings(section, picker.value, request.signal);
    };

    picker.addEventListener('change', updateRatings);
    updateRatings();
}

async function loadPublicRatings(section, type, signal) {
    const status = section.querySelector('[role="status"]');
    const list = section.querySelector('ol');
    const limit = 5;
    const url = new URL('https://rate-the-world.vercel.app/api/public/profiles/robert');
    url.searchParams.set('limit', limit);
    if (type) url.searchParams.set('type', type);

    list.hidden = true;
    status.textContent = 'Loading ratings…';
    try {
        const response = await fetch(url, {
            credentials: 'omit',
            signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        });
        if (!response.ok) throw new Error(`Ratings request failed (${response.status})`);

        const { ratings } = await response.json();
        if (signal.aborted) return;
        const rows = ratings.slice(0, limit).map(({ name, type, score, creators = [] }) => {
            const row = document.createElement('li');
            const layout = document.createElement('div');
            layout.className = 'public-rating-row';
            const details = document.createElement('div');
            const title = document.createElement('span');
            title.className = 'public-rating-name';
            title.textContent = name;
            const metadata = document.createElement('span');
            metadata.className = 'public-rating-type';
            metadata.textContent = creators.length ? `${type} · ${creators.join(', ')}` : type;
            const rating = document.createElement('span');
            rating.className = 'public-rating-score';
            rating.textContent = `${score}/10`;

            details.append(title, metadata);
            layout.append(details, rating);
            row.append(layout);
            return row;
        });
        if (rows.length === 0) {
            status.textContent = 'No public ratings yet.';
            return;
        }
        list.replaceChildren(...rows);
        list.hidden = false;
        status.textContent = '';
    } catch {
        if (!signal.aborted) status.textContent = 'Ratings are unavailable right now.';
    }
}

async function renderAbout() {
    contentDiv.innerHTML = '<h1>About Me</h1><p>Loading...</p>';
    const xpData = await fetchJSON('data/experience.json');
    if (window.location.hash !== '#about') return;

    contentDiv.innerHTML = `
        <h1>About Me</h1>
        <p>I'm a software engineer based in the SF Bay Area. I started my coding journey back in 2011 on a website called Scratch. Fast forward to today, and I've had the incredible opportunity to contribute to software projects for a
        <a
            href="https://www.bart.gov/"
            target="_blank"
            rel="noreferrer noopener">public transit system</a
        >, a
        <a
            href="https://www.amyris.com/"
            target="_blank"
            rel="noreferrer noopener">cutting-edge biotech company</a
        >, and a 
        <a
            href="https://c3.ai/"
            target="_blank"
            rel="noreferrer noopener">leader in enterprise AI</a
        >, among many others.</p>
        <p>When I'm not hacking away at the keyboard, I'm usually traveling, reading a good book, or binge-watching the latest TV show. I love learning new skills and hobbies.</p>
        <p>Check out my <a href="#sidequests">Side Quests</a> page to see what I'm currently exploring.</p>
        
        <h3 style="margin-top:2rem;">Experience</h3>
        <div style="display: flex; flex-direction: column; gap: 1rem; margin-bottom: 2rem;">
            ${xpData ? xpData.map(exp => `
                <a href="${exp.url}" target="_blank" rel="noreferrer noopener" class="card xp-link" style="margin-bottom: 0;">
                    <h4 class="xp-title" style="margin-top: 0; margin-bottom: 0.25rem;">${exp.title} — ${exp.company}</h4>
                    <p class="xp-meta">${exp.start_date.toUpperCase()} – ${exp.end_date.toUpperCase()}</p>
                    <p class="xp-desc">${exp.description}</p>
                    <div style="margin-top: 1rem;">
                        ${(exp.tools || []).map(tool => `<span class="tag-skill">${tool}</span>`).join('')}
                    </div>
                </a>
            `).join('') : '<p>Failed to load experience data.</p>'}
        </div>

        <h3 style="margin-top:2rem;"><a href="">View Full Resume</a></h3>
    `;
}

async function renderProjects() {
    contentDiv.innerHTML = '<h1>Projects</h1><p>Loading...</p>';
    const data = await fetchJSON('data/projects.json');
    if (window.location.hash !== '#projects') return;
    if (!data) return contentDiv.innerHTML = '<h1>Projects</h1><p>Failed to load data. Ensure data/projects.json exists.</p>';

    const html = `
        <h1>Projects</h1>
        <p>A selection of my personal work and experiments.</p>
        <div class="grid">
            ${data.map(p => `
                <div class="card">
                    <h3>${p.title}</h3>
                    <p style="color:var(--text-muted); font-size:0.95rem; flex-grow:1;">${p.description}</p>
                    <div class="tags">
                        ${(p.tags || []).map(t => `<span class="tag">${t}</span>`).join('')}
                    </div>
                    <div class="card-links">
                        ${p.repo ? `<a href="${p.repo}" target="_blank">Repository</a>` : ''}
                        ${p.demo ? `<a href="${p.demo}" target="_blank">Live Demo</a>` : ''}
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    contentDiv.innerHTML = html;
}







async function renderSideQuests(hash) {
    contentDiv.innerHTML = '<h1>Side Quests</h1><p>Loading...</p>';
    const endpoint = document.querySelector('meta[name="quests-api"]').content;
    const source = location.pathname === '/preview' ? '/api/sidequests' : endpoint || 'data/sidequests.json';
    const board = await fetchJSON(source, { cache: 'no-store' });
    if (location.hash !== hash) return;
    if (!board) return contentDiv.innerHTML = '<h1>Side Quests</h1><p>Failed to load data.</p>';

    const data = board.quests;
    const titles = new Map(data.map(q => [q.id, q.title]));
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

    const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
    const renderDate = date => date
        ? `<time class="quest-date" datetime="${escape(date)}">${dateFormat.format(new Date(date))}</time>`
        : '';

    function progressSummary(quest) {
        const completed = quest.items?.filter(item => item.done) ?? [];
        const progress = quest.progress ?? (quest.items?.length && {
            completed: completed.length,
            total: quest.items.length,
        });
        if (!progress) return '';

        // Use the editable completion date first, then check order for same-day ties.
        const latest = completed.reduce((last, item) => {
            if (item.date !== last.date) return (item.date || '') > (last.date || '') ? item : last;
            return (item.checkedAt || '') >= (last.checkedAt || '') ? item : last;
        }, completed[0]);
        return `
            <label class="quest-progress">
                <span>${escape(progress.label || 'Completed')} <strong>${progress.completed} of ${progress.total}</strong></span>
                <progress value="${progress.completed}" max="${progress.total}"></progress>
            </label>
            ${latest ? `<div class="quest-latest">${latest.date || latest.checkedAt ? 'Latest' : 'Completed'} · ${escape(latest.name)}</div>` : ''}
        `;
    }

    const getStatusClass = (status) => {
        const s = status.toLowerCase();
        if (s.includes('inspired')) return 'status-inspired';
        if (s.includes('active')) return 'status-active';
        if (s.includes('realized')) return 'status-realized';
        if (s.includes('ongoing')) return 'status-ongoing';
        return 'status-inspired';
    };

    // Calculate counts for Inspired, Active, Realized, Ongoing
    let counts = { inspired: 0, active: 0, realized: 0, ongoing: 0 };
    data.forEach(q => {
        const s = q.status.toLowerCase();
        if (s.includes('inspired')) counts.inspired++;
        else if (s.includes('active')) counts.active++;
        else if (s.includes('realized')) counts.realized++;
        else if (s.includes('ongoing')) counts.ongoing++;
    });

    // Keep track of active filters
    let activeFilters = new Set(['inspired', 'active', 'ongoing', 'realized']);

    contentDiv.innerHTML = `
        <h1>Side Quests</h1>
        <p>Personal goals and ongoing adventures.</p>
        
        <div class="qr-counters" role="group" aria-label="Filter side quests by status">
            <button class="qr-counter is-active" aria-pressed="true" data-filter="inspired" type="button">
                <span class="qr-counter-label">Inspired</span>
                <span class="qr-counter-value">${counts.inspired}</span>
            </button>
            <button class="qr-counter is-active" aria-pressed="true" data-filter="active" type="button">
                <span class="qr-counter-label">Active</span>
                <span class="qr-counter-value">${counts.active}</span>
            </button>
            <button class="qr-counter is-active" aria-pressed="true" data-filter="ongoing" type="button">
                <span class="qr-counter-label">Ongoing</span>
                <span class="qr-counter-value">${counts.ongoing}</span>
            </button>
            <button class="qr-counter is-active" aria-pressed="true" data-filter="realized" type="button">
                <span class="qr-counter-label">Realized</span>
                <span class="qr-counter-value">${counts.realized}</span>
            </button>
        </div>
        ${board.profiles.length ? `
        <section class="activity-profiles" aria-labelledby="activity-profiles-title">
            <h2 id="activity-profiles-title" class="category-header"><span class="category-badge-wrapper">Activity profiles</span></h2>
            <ul class="activity-profile-list">
                ${board.profiles.map(profile => `
                    <li><a class="activity-profile" href="${escape(profile.url)}">
                        <strong>${escape(profile.name)}</strong>
                        <span>@${escape(profile.handle.trim().replace(/^@+/, ""))}</span>
                    </a></li>
                `).join('')}
            </ul>
        </section>` : ''}
        <p id="quests-result" class="visually-hidden" role="status"></p>
        <div id="quests-container"></div>
    `;

    const renderBoard = () => {
        // Filter data based on active buttons
        const filteredData = data.filter(q => {
            const s = q.status.toLowerCase();
            if (s.includes('inspired') && activeFilters.has('inspired')) return true;
            if (s.includes('active') && activeFilters.has('active')) return true;
            if (s.includes('ongoing') && activeFilters.has('ongoing')) return true;
            if (s.includes('realized') && activeFilters.has('realized')) return true;
            return false;
        });

        document.getElementById('quests-result').textContent =
            `${filteredData.length} ${filteredData.length === 1 ? 'quest' : 'quests'} shown.`;

        const categories = Object.create(null);
        filteredData.forEach(q => {
            const cat = q.category || 'Uncategorized';
            if (!categories[cat]) categories[cat] = [];
            categories[cat].push(q);
        });

        let html = '';

        if (filteredData.length === 0) {
            html = '<p style="margin-top:2rem; color:var(--text-muted);">No quests match the selected filters.</p>';
        } else {
            for (const [cat, quests] of Object.entries(categories)) {
                html += `<h3 class="category-header"><span class="category-badge-wrapper">${escape(cat)}</span></h3>`;
                html += `<div class="quests-board">`;
                quests.sort((first, second) =>
                    Number(getStatusClass(second.status) === 'status-active') -
                    Number(getStatusClass(first.status) === 'status-active'));
                html += quests.map(q => `
                    <div class="quest-item ${getStatusClass(q.status) === 'status-realized' ? 'quest-item-realized' : ''}"${q.id ? ` id="quest-${escape(q.id)}" tabindex="-1"` : ''}>
                        <div class="quest-content">
                            <h4>${escape(q.title)}</h4>
                            ${renderDate(q.date)}
                            <p style="margin: 0; color: var(--text-muted); font-size: 0.95rem;">${escape(q.description)}</p>
                            ${progressSummary(q)}
                        </div>
                        <div class="status-badge ${getStatusClass(q.status)}">${getStatusClass(q.status) === 'status-realized' ? '<span aria-hidden="true">✓</span> ' : ''}${escape(q.status)}</div>
                        ${(q.links || []).map(id => `
                            <a class="quest-related" href="#sidequests/${escape(id)}">
                                <span>Next quest</span>
                                <strong>${escape(titles.get(id))}</strong>
                            </a>
                        `).join('')}
                        ${q.items?.length ? `
                            <details class="quest-checklist">
                                <summary>Checklist</summary>
                                <ul class="quest-items">
                                    ${q.items.map(item => `
                                        <li>${item.done ? `✓ <s>${escape(item.name)}</s>` : `○ ${escape(item.name)}`}
                                            ${renderDate(item.date)}
                                        </li>
                                    `).join('')}
                                </ul>
                            </details>
                        ` : ''}
                    </div>
                `).join('');
                html += `</div>`;
            }
        }

        const container = document.getElementById('quests-container');
        container.innerHTML = html;
        container.querySelectorAll('.quest-checklist').forEach(details => {
            const card = details.closest('.quest-item');
            card.classList.add('expandable');
            card.addEventListener('click', event => {
                if (!event.target.closest('details, a') && !window.getSelection().toString()) {
                    details.open = !details.open;
                }
            });
        });
    };

    // Add event listeners to buttons
    document.querySelectorAll('.qr-counter').forEach(btn => {
        btn.addEventListener('click', () => {
            const filter = btn.getAttribute('data-filter');
            if (activeFilters.has(filter)) {
                activeFilters.delete(filter);
                btn.classList.remove('is-active');
            } else {
                activeFilters.add(filter);
                btn.classList.add('is-active');
            }
            btn.setAttribute('aria-pressed', String(activeFilters.has(filter)));
            renderBoard();
        });
    });

    renderBoard();

    const questId = hash.split('/')[1];
    const quest = document.getElementById(`quest-${questId}`);
    if (quest) {
        quest.focus({ preventScroll: true });
        quest.scrollIntoView({ block: 'nearest' });
    }
}



async function renderPost(slug) {
    contentDiv.innerHTML = '<p>Loading post...</p>';
    try {
        const response = await fetch(`posts/${slug}.md`);
        if (!response.ok) throw new Error('Post not found');
        const text = await response.text();
        if (window.location.hash !== `#post/${slug}`) return;

        // Strip out frontmatter roughly if it exists
        let mdContent = text;
        if (mdContent.startsWith('---')) {
            const endOfFrontmatter = mdContent.indexOf('---', 3);
            if (endOfFrontmatter > -1) {
                mdContent = mdContent.substring(endOfFrontmatter + 3).trim();
            }
        }

        // Use marked.js to parse the Markdown directly
        const html = marked.parse(mdContent);
        contentDiv.innerHTML = `
            <div style="margin-bottom: 2rem;">
                <a href="#writing" style="font-size: 0.95rem; color: var(--text-muted); text-decoration: none;">&larr; Back to writing</a>
            </div>
            <article class="markdown-body">
                ${html}
            </article>
        `;
    } catch (err) {
        if (window.location.hash !== `#post/${slug}`) return;
        console.error(err);
        contentDiv.innerHTML = '<h1>Post Not Found</h1><p>Sorry, the post you are looking for does not exist.</p>';
    }
}

function renderNotFound() {
    contentDiv.innerHTML = '<h1>404</h1><p>Page not found.</p>';
}

router(false);
