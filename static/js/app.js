// State Management
let allNotes = [];
let filteredNotes = [];
let activeFilter = 'all';
let searchQuery = '';
let sortOrder = 'desc'; // 'desc' (latest first) or 'asc' (oldest first)
let selectedNoteId = null;

// DOM Elements
const notesFeed = document.getElementById('notes-feed');
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const refreshBtn = document.getElementById('refresh-btn');
const refreshSpinner = document.getElementById('refresh-spinner');
const retryBtn = document.getElementById('retry-btn');
const resetSearchBtn = document.getElementById('reset-search-btn');
const searchInput = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear-btn');
const typeFilters = document.getElementById('type-filters');
const sortDescBtn = document.getElementById('sort-desc');
const sortAscBtn = document.getElementById('sort-asc');
const feedStatusText = document.getElementById('feed-status-text');

// Stat Elements
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCount = document.getElementById('char-count');
const charGaugeFill = document.getElementById('char-gauge-fill');
const tweetWarningBanner = document.getElementById('tweet-warning-banner');
const modalCopyBtn = document.getElementById('modal-copy-btn');
const modalTweetBtn = document.getElementById('modal-tweet-btn');

// Toast Notification System
function showToast(message, type = 'success', duration = 3000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    // Icon selection
    let icon = '✓';
    if (type === 'warning') icon = '⚠';
    if (type === 'error') icon = '✗';
    
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'toast-in 0.3s cubic-bezier(0.4, 0, 0.2, 1) reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// Fetch Notes from API
async function fetchNotes(forceRefresh = false) {
    showLoading();
    
    try {
        const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === 'error') {
            throw new Error(data.message);
        }
        
        allNotes = data.notes || [];
        
        // Update feed status text
        if (data.last_updated) {
            const date = new Date(data.last_updated);
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            feedStatusText.textContent = `Last updated at ${timeStr} (${data.source === 'cache' ? 'cached' : 'live'})`;
        }
        
        if (data.status === 'warning') {
            showToast(data.message, 'warning', 5000);
        } else {
            showToast(forceRefresh ? 'Release notes refreshed successfully!' : 'Loaded release notes.');
        }
        
        processAndRender();
    } catch (error) {
        console.error('Fetch error:', error);
        showError(error.message || 'An unexpected error occurred while loading notes.');
    }
}

// Filter and Sort Processing
function processAndRender() {
    // 1. Filter notes by type
    filteredNotes = allNotes.filter(note => {
        if (activeFilter === 'all') return true;
        return note.type.toLowerCase() === activeFilter.toLowerCase();
    });
    
    // 2. Filter notes by search query
    if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase().trim();
        filteredNotes = filteredNotes.filter(note => {
            return (
                note.type.toLowerCase().includes(query) ||
                note.date.toLowerCase().includes(query) ||
                note.content_text.toLowerCase().includes(query)
            );
        });
    }
    
    // 3. Sort notes by date
    filteredNotes.sort((a, b) => {
        const dateA = new Date(a.raw_date || a.date);
        const dateB = new Date(b.raw_date || b.date);
        
        if (sortOrder === 'desc') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });
    
    // 4. Update Stats & Filter counters
    updateSidebarStats();
    
    // 5. Render to UI
    renderNotes();
}

// Render Notes Feed
function renderNotes() {
    notesFeed.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        hideAllStates();
        emptyState.style.display = 'flex';
        return;
    }
    
    hideAllStates();
    
    // Group notes by date
    const groupedNotes = {};
    filteredNotes.forEach(note => {
        if (!groupedNotes[note.date]) {
            groupedNotes[note.date] = [];
        }
        groupedNotes[note.date].push(note);
    });
    
    // Keep track of chronological order of dates in filtered notes
    const uniqueDates = [];
    filteredNotes.forEach(note => {
        if (!uniqueDates.includes(note.date)) {
            uniqueDates.push(note.date);
        }
    });
    
    uniqueDates.forEach(date => {
        const notes = groupedNotes[date];
        
        // Create day group container
        const dayGroup = document.createElement('div');
        dayGroup.className = 'day-group';
        
        // Day timeline marker
        const dayMarker = document.createElement('div');
        dayMarker.className = 'day-marker';
        dayGroup.appendChild(dayMarker);
        
        // Day title
        const dayTitle = document.createElement('h3');
        dayTitle.className = 'day-title';
        dayTitle.textContent = date;
        dayGroup.appendChild(dayTitle);
        
        // Render each card for that day
        notes.forEach(note => {
            const card = document.createElement('article');
            card.className = `note-card ${selectedNoteId === note.id ? 'selected' : ''}`;
            card.setAttribute('id', note.id);
            card.setAttribute('aria-selected', selectedNoteId === note.id ? 'true' : 'false');
            
            // Generate standard badge class
            const badgeClass = note.type.toLowerCase().replace(/\s+/g, '-');
            
            // Build card DOM
            card.innerHTML = `
                <div class="card-header">
                    <div class="card-meta">
                        <span class="badge ${badgeClass}">${note.type}</span>
                    </div>
                    <div class="select-indicator" title="Select update">
                        <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </div>
                </div>
                <div class="card-content">
                    ${note.content_html}
                </div>
                <div class="card-actions">
                    <button class="action-btn copy-btn" title="Copy text to clipboard" aria-label="Copy text">
                        <svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                    </button>
                    <button class="action-btn tweet-btn" title="Compose Tweet about this update" aria-label="Tweet update">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                    </button>
                </div>
            `;
            
            // Click card to select
            card.addEventListener('click', (e) => {
                // If clicked an action button or a link inside content, ignore card selection logic
                if (e.target.closest('.action-btn') || e.target.closest('a')) {
                    return;
                }
                toggleCardSelection(note.id);
            });
            
            // Action button event handlers
            card.querySelector('.copy-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                copyTextToClipboard(note.content_text, 'Note content copied to clipboard!');
            });
            
            card.querySelector('.tweet-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                openTweetComposer(note);
            });
            
            dayGroup.appendChild(card);
        });
        
        notesFeed.appendChild(dayGroup);
    });
}

// Toggle Card Selection
function toggleCardSelection(noteId) {
    const cardElements = document.querySelectorAll('.note-card');
    
    if (selectedNoteId === noteId) {
        selectedNoteId = null;
        cardElements.forEach(el => {
            el.classList.remove('selected');
            el.setAttribute('aria-selected', 'false');
        });
    } else {
        selectedNoteId = noteId;
        cardElements.forEach(el => {
            if (el.getAttribute('id') === noteId) {
                el.classList.add('selected');
                el.setAttribute('aria-selected', 'true');
            } else {
                el.classList.remove('selected');
                el.setAttribute('aria-selected', 'false');
            }
        });
    }
}

// Dynamic Sidebar Stats & Counter Rendering
function updateSidebarStats() {
    // Total numbers
    statTotal.textContent = allNotes.length;
    
    // Features count
    const featuresCount = allNotes.filter(n => n.type.toLowerCase() === 'feature').length;
    statFeatures.textContent = featuresCount;
    
    // Dynamic Filter buttons inside sidebar based on actual feed data
    // Gather all types
    const typesMap = {};
    allNotes.forEach(note => {
        const t = note.type;
        typesMap[t] = (typesMap[t] || 0) + 1;
    });
    
    // Keep 'all' counter
    document.getElementById('count-all').textContent = allNotes.length;
    
    // Render/refresh filter list elements
    // We will clear any existing buttons except the "All Updates" button
    const allBtn = document.getElementById('filter-all');
    typeFilters.innerHTML = '';
    typeFilters.appendChild(allBtn);
    
    // Add buttons sorted by frequency or name
    Object.keys(typesMap).sort().forEach(type => {
        const count = typesMap[type];
        const btn = document.createElement('button');
        btn.className = `filter-btn ${activeFilter.toLowerCase() === type.toLowerCase() ? 'active' : ''}`;
        btn.setAttribute('data-type', type.toLowerCase());
        
        // Badge color scheme indicator
        btn.innerHTML = `
            <span class="dot"></span>
            <span class="label">${type}s</span>
            <span class="count">${count}</span>
        `;
        
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = type.toLowerCase();
            processAndRender();
        });
        
        typeFilters.appendChild(btn);
    });
}

// Copy to clipboard helper
function copyTextToClipboard(text, successMsg = 'Copied to clipboard!') {
    navigator.clipboard.writeText(text).then(() => {
        showToast(successMsg);
    }).catch(err => {
        console.error('Clipboard copy failed:', err);
        showToast('Failed to copy to clipboard', 'error');
    });
}

// Tweet composer modal logic
function openTweetComposer(note) {
    selectedNoteId = note.id;
    
    // Build initial tweet text dynamically fitting character limit
    const link = note.link || '';
    const prefix = `📢 BigQuery ${note.type} (${note.date}):\n\n`;
    const suffix = `\n\nRead more: ${link}\n#BigQuery #GoogleCloud`;
    
    const budget = 280 - prefix.length - suffix.length;
    let content = note.content_text;
    
    if (content.length > budget) {
        content = content.substring(0, budget - 3) + '...';
    }
    
    tweetTextarea.value = `${prefix}${content}${suffix}`;
    
    updateCharCounter();
    
    // Open Modal
    tweetModal.style.display = 'flex';
    // Accessibility
    tweetModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    
    // Use timeout to trigger CSS animation transition
    setTimeout(() => {
        tweetModal.classList.add('active');
        tweetTextarea.focus();
    }, 10);
}

function closeTweetComposer() {
    tweetModal.classList.remove('active');
    tweetModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    
    setTimeout(() => {
        tweetModal.style.display = 'none';
    }, 250);
}

function updateCharCounter() {
    const len = tweetTextarea.value.length;
    charCount.textContent = len;
    
    // Update gauge bar width
    const percentage = Math.min((len / 280) * 100, 100);
    charGaugeFill.style.width = `${percentage}%`;
    
    // Style counters and gauges
    charCount.className = 'char-count';
    charGaugeFill.className = 'char-gauge-fill';
    
    if (len > 280) {
        charCount.classList.add('danger');
        charGaugeFill.classList.add('danger');
        tweetWarningBanner.style.display = 'flex';
        modalTweetBtn.disabled = true;
    } else if (len > 250) {
        charCount.classList.add('warning');
        charGaugeFill.classList.add('warning');
        tweetWarningBanner.style.display = 'none';
        modalTweetBtn.disabled = false;
    } else {
        tweetWarningBanner.style.display = 'none';
        modalTweetBtn.disabled = false;
    }
}

// Display state helpers
function showLoading() {
    hideAllStates();
    loadingState.style.display = 'flex';
    refreshBtn.classList.add('loading');
    refreshBtn.disabled = true;
}

function showError(message) {
    hideAllStates();
    errorMessage.textContent = message;
    errorState.style.display = 'flex';
    refreshBtn.classList.remove('loading');
    refreshBtn.disabled = false;
}

function hideAllStates() {
    loadingState.style.display = 'none';
    errorState.style.display = 'none';
    emptyState.style.display = 'none';
    notesFeed.innerHTML = '';
}

// Event Listeners Setup
function initApp() {
    // 1. Initial Load
    fetchNotes();
    
    // 2. Refresh Button Click
    refreshBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // 3. Retry Button Click
    retryBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // 4. Reset Filters/Search
    const resetSearchHandler = () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        
        // Reset type filters
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById('filter-all').classList.add('active');
        activeFilter = 'all';
        
        processAndRender();
    };
    resetSearchBtn.addEventListener('click', resetSearchHandler);
    
    // 5. Search inputs
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        if (searchQuery.trim() !== '') {
            searchClearBtn.style.display = 'block';
        } else {
            searchClearBtn.style.display = 'none';
        }
        processAndRender();
    });
    
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        searchInput.focus();
        processAndRender();
    });
    
    // 6. Base Filter All listener
    document.getElementById('filter-all').addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        e.currentTarget.classList.add('active');
        activeFilter = 'all';
        processAndRender();
    });
    
    // 7. Sort radio buttons
    sortDescBtn.addEventListener('click', () => {
        sortDescBtn.classList.add('active');
        sortDescBtn.setAttribute('aria-checked', 'true');
        sortAscBtn.classList.remove('active');
        sortAscBtn.setAttribute('aria-checked', 'false');
        sortOrder = 'desc';
        processAndRender();
    });
    
    sortAscBtn.addEventListener('click', () => {
        sortAscBtn.classList.add('active');
        sortAscBtn.setAttribute('aria-checked', 'true');
        sortDescBtn.classList.remove('active');
        sortDescBtn.setAttribute('aria-checked', 'false');
        sortOrder = 'asc';
        processAndRender();
    });
    
    // 8. Tweet composer modal events
    modalCloseBtn.addEventListener('click', closeTweetComposer);
    
    // Click outside modal block to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetComposer();
        }
    });
    
    tweetTextarea.addEventListener('input', updateCharCounter);
    
    modalCopyBtn.addEventListener('click', () => {
        copyTextToClipboard(tweetTextarea.value, 'Tweet content copied!');
    });
    
    modalTweetBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > 280) return;
        
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        
        closeTweetComposer();
        showToast('Opened post composer on X!');
    });
    
    // Esc key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.classList.contains('active')) {
            closeTweetComposer();
        }
    });
}

// Initialise application when DOM is fully loaded
document.addEventListener('DOMContentLoaded', initApp);
