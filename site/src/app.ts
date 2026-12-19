/**
 * Imigi Studio - Core Application Controller
 * Handles navigation state, global tool search, theme toggling, recent tools, and dynamic script loading.
 */
(function() {
    'use strict';

    // --- 1. TOOL CATALOG & ROUTE SCRIPT MAPPINGS ---
    const toolCatalog = [
        { label: 'Image Compressor', href: '/image-compressor', category: 'image', formats: ['jpg', 'png', 'webp'], tags: ['compress', 'optimize', 'resize'] },
        { label: 'Image Resizer', href: '/image-resizer', category: 'image', formats: ['jpg', 'png', 'webp'], tags: ['resize', 'crop', 'dimensions'] },
        { label: 'JPG to PNG', href: '/jpg-to-png', category: 'image', formats: ['jpg', 'png'], tags: ['convert', 'format'] },
        { label: 'PNG to JPG', href: '/png-to-jpg', category: 'image', formats: ['png', 'jpg'], tags: ['convert', 'format'] },
        { label: 'PNG to WebP', href: '/png-to-webp', category: 'image', formats: ['png', 'webp'], tags: ['convert', 'web', 'optimize'] },
        { label: 'JPG to WebP', href: '/jpg-to-webp', category: 'image', formats: ['jpg', 'webp'], tags: ['convert', 'web', 'optimize'] },
        { label: 'Image Cropper', href: '/image-cropper', category: 'image', formats: ['jpg', 'png', 'webp'], tags: ['crop', 'frame', 'trim'] },
        { label: 'Image Rotator', href: '/image-rotator', category: 'image', formats: ['jpg', 'png', 'webp'], tags: ['rotate', 'orientation', 'angle'] },
        { label: 'Passport Photo Maker', href: '/passport-photo-maker', category: 'image', formats: ['jpg', 'png'], tags: ['passport', 'photo', 'headshot'] },
        { label: 'PDF Merge', href: '/merge-pdf', category: 'pdf', formats: ['pdf'], tags: ['merge', 'combine', 'document'] },
        { label: 'PDF Split', href: '/split-pdf', category: 'pdf', formats: ['pdf'], tags: ['split', 'extract', 'pages'] },
        { label: 'PDF Compress', href: '/compress-pdf', category: 'pdf', formats: ['pdf'], tags: ['compress', 'optimize', 'reduce'] },
        { label: 'JPG to PDF', href: '/jpg-to-pdf', category: 'pdf', formats: ['jpg', 'pdf'], tags: ['convert', 'document', 'pages'] },
        { label: 'PDF to Images', href: '/pdf-to-images', category: 'pdf', formats: ['pdf', 'jpg', 'png'], tags: ['export', 'images', 'pages'] },
        { label: 'Rotate PDF', href: '/rotate-pdf', category: 'pdf', formats: ['pdf'], tags: ['rotate', 'orientation'] },
        { label: 'Delete PDF Pages', href: '/delete-pdf-pages', category: 'pdf', formats: ['pdf'], tags: ['delete', 'remove', 'pages'] },
        { label: 'Extract PDF Pages', href: '/extract-pdf-pages', category: 'pdf', formats: ['pdf'], tags: ['copy', 'extract', 'pages'] },
        { label: 'PDF Page Editor', href: '/pdf-page-editor', category: 'pdf', formats: ['pdf'], tags: ['watermark', 'numbers', 'reorder', 'rotate'] },
        { label: 'Video Studio', href: '/videos', category: 'video', formats: ['mp4', 'mov', 'webm'], tags: ['video', 'studio', 'render'] },
        { label: 'Video Enhancer', href: '/video-enhancer', category: 'video', formats: ['mp4', 'mov', 'webm'], tags: ['video', 'enhance', 'subtitle', 'speed'] },
        { label: 'Image Batch Converter', href: '/image-batch-converter', category: 'image', formats: ['jpg', 'png', 'webp'], tags: ['batch', 'convert', 'folder'] },
        { label: 'Video Cropper', href: '/video-cropper', category: 'video', formats: ['mp4', 'mov', 'webm'], tags: ['video', 'crop', 'frame'] },
        { label: 'Video Trimmer', href: '/video-trimmer', category: 'video', formats: ['mp4', 'mov', 'webm'], tags: ['trim', 'cut', 'timeline'] },
        { label: 'Video Filters', href: '/video-filters', category: 'video', formats: ['mp4', 'mov', 'webm'], tags: ['filter', 'effect', 'enhance'] },
        { label: 'Document Scanner', href: '/document-scanner', category: 'scanner', formats: ['jpg', 'png'], tags: ['scan', 'document', 'ocr'] },
        { label: 'Document Enhancer', href: '/document-enhancer', category: 'scanner', formats: ['jpg', 'png'], tags: ['scan', 'clean', 'deskew'] },
        { label: 'OCR Text', href: '/ocr-text', category: 'scanner', formats: ['jpg', 'png', 'pdf'], tags: ['ocr', 'text', 'scan'] },
        { label: 'QR Code Scanner', href: '/qr-code-scanner', category: 'scanner', formats: ['jpg', 'png'], tags: ['qr', 'scan'] },
        { label: 'Image to Base64', href: '/image-to-base64', category: 'utility', formats: ['jpg', 'png', 'webp'], tags: ['base64', 'encode'] },
        { label: 'Base64 to Image', href: '/base64-to-image', category: 'utility', formats: ['base64', 'png'], tags: ['decode', 'base64'] }
    ];

    // --- 2. DYNAMIC ES-MODULE LOADER ---
    async function initDynamicScripts() {
        const path = window.location.pathname.replace(/\/$/, '') || '/';
        const moduleLoaders: Record<string, () => Promise<unknown>> = {
            'image-tools': () => import('./image-tools'),
            'pdf-tools': () => import('./pdf-tools'),
            'scanner-tools': () => import('./scanner-tools'),
            'video-tools': () => import('./video-tools'),
        };
        const modules: Record<string, string[]> = {
            '/image-tools': ['image-tools'],
            '/image-compressor': ['image-tools'],
            '/image-resizer': ['image-tools'],
            '/jpg-to-png': ['image-tools'],
            '/png-to-jpg': ['image-tools'],
            '/webp-converter': ['image-tools'],
            '/png-to-webp': ['image-tools'],
            '/jpg-to-webp': ['image-tools'],
            '/image-cropper': ['image-tools'],
            '/image-rotator': ['image-tools'],
            '/image-batch-converter': ['image-tools'],
            '/passport-photo-maker': ['image-tools'],
            '/base64-to-image': ['image-tools'],
            '/image-to-base64': ['image-tools'],
            '/document-scanner': ['image-tools', 'scanner-tools'],
            '/document-enhancer': ['image-tools', 'scanner-tools'],
            '/qr-code-scanner': ['image-tools', 'scanner-tools'],
            '/ocr-text': ['image-tools', 'scanner-tools'],
            '/merge-pdf': ['image-tools', 'pdf-tools'],
            '/split-pdf': ['image-tools', 'pdf-tools'],
            '/compress-pdf': ['image-tools', 'pdf-tools'],
            '/jpg-to-pdf': ['image-tools', 'pdf-tools'],
            '/pdf-to-images': ['image-tools', 'pdf-tools'],
            '/rotate-pdf': ['image-tools', 'pdf-tools'],
            '/delete-pdf-pages': ['image-tools', 'pdf-tools'],
            '/extract-pdf-pages': ['image-tools', 'pdf-tools'],
            '/pdf-page-editor': ['image-tools', 'pdf-tools'],
            '/videos': ['video-tools'],
            '/video-enhancer': ['image-tools', 'video-tools'],
            '/video-cropper': ['image-tools', 'video-tools'],
            '/video-trimmer': ['image-tools', 'video-tools'],
            '/video-filters': ['image-tools', 'video-tools']
        };

        for (const moduleName of modules[path] || []) {
            try {
                await moduleLoaders[moduleName]?.();
            } catch (error) {
                console.warn(`[app] unable to load ${moduleName}:`, error);
            }
        }
    }

    // --- 3. THEME TOGGLER ---
    function initTheme() {
        const toggleBtn = document.getElementById('theme-toggle');
        if (!toggleBtn) return;

        function applyTheme(theme) {
            const isDark = theme === 'dark';
            document.documentElement.classList.toggle('dark', isDark);
            document.body.classList.toggle('light-mode', !isDark);
            toggleBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
            toggleBtn.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
        }

        applyTheme(localStorage.getItem('imigi-theme') || 'dark');

        toggleBtn.addEventListener('click', () => {
            const nextTheme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
            applyTheme(nextTheme);
            localStorage.setItem('imigi-theme', nextTheme);
        });
    }

    // --- 4. GLOBAL SEARCH & AUTOCOMPLETE ---
    function initSearch() {
        const searchInput = document.getElementById('global-tool-search') as HTMLInputElement | null;
        const searchResults = document.getElementById('global-tool-results') as HTMLElement | null;
        const searchBox = document.querySelector('.search-box') as HTMLElement | null;

        if (!searchInput || !searchResults) return;

        function normalize(val: unknown): string {
            return String(val || '').toLowerCase().trim();
        }

        function renderResults(query: unknown): void {
            const q = normalize(query);
            const matches = !q ? toolCatalog.slice(0, 5) : toolCatalog.filter(item => {
                const haystack = [item.label, item.category, ...(item.formats || []), ...(item.tags || [])].join(' ').toLowerCase();
                return haystack.includes(q);
            }).slice(0, 6);

            if (!matches.length) {
                searchResults.innerHTML = '<div class="p-3 text-xs text-slate-500 text-center">No matching tools or formats found.</div>';
                searchResults.hidden = false;
                return;
            }

            searchResults.innerHTML = matches.map(item => `
                <a class="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-800/80 transition text-xs border-b border-slate-800/60 last:border-0" href="${item.href}">
                    <span class="font-medium text-slate-200">${item.label}</span>
                    <span class="font-mono text-[10px] text-indigo-400 uppercase bg-slate-950 px-2 py-0.5 rounded">${item.category}</span>
                </a>
            `).join('');
            searchResults.hidden = false;
        }

        searchInput.addEventListener('input', (event: Event) => {
            searchInput.setAttribute('aria-expanded', 'true');
            const input = event.target as HTMLInputElement;
            renderResults(input.value);
        });
        searchInput.addEventListener('focus', () => {
            searchInput.setAttribute('aria-expanded', 'true');
            renderResults(searchInput.value);
        });

        searchInput.addEventListener('keydown', event => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const links = Array.from(searchResults.querySelectorAll('a'));
            if (!links.length) return;

            event.preventDefault();
            const activeIndex = links.findIndex(link => link === document.activeElement);
            const direction = event.key === 'ArrowDown' ? 1 : -1;
            const nextIndex = activeIndex < 0
                ? (direction === 1 ? 0 : links.length - 1)
                : (activeIndex + direction + links.length) % links.length;
            links[nextIndex].focus();
        });

        // Keyboard shortcut '/' to focus search
        document.addEventListener('keydown', e => {
            if (e.key === '/' && document.activeElement !== searchInput) {
                e.preventDefault();
                searchInput.focus();
            }
            if (e.key === 'Escape') {
                searchResults.hidden = true;
                searchInput.setAttribute('aria-expanded', 'false');
                searchInput.blur();
            }
        });

        document.addEventListener('click', (e: MouseEvent) => {
            const target = e.target instanceof Node ? e.target : null;
            if (target && searchBox && searchResults && !searchBox.contains(target) && !searchResults.contains(target)) {
                searchResults.hidden = true;
                searchInput.setAttribute('aria-expanded', 'false');
                searchInput.blur();
            }
        });
    }

    // --- 5. SIDEBAR RAIL & NAVIGATION STATE ---
    function initNavigation() {
        const serverButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.server-button'));
        const sidebarSections = Array.from(document.querySelectorAll<HTMLElement>('.sidebar-section'));
        const discordShell = document.querySelector<HTMLElement>('.discord-shell');
        const mobileMenuButton = document.getElementById('mobile-menu-button');
        const storageKey = 'imigi-nav-state';

        function setMobileMenuOpen(open: boolean): void {
            if (!discordShell || !mobileMenuButton) return;
            discordShell.classList.toggle('is-open', open);
            mobileMenuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
            mobileMenuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
        }

        const categoryRoutes = {
            overview: ['/', '/about', '/contact', '/images', '/image-tools', '/pdf-tools', '/video-tools', '/scanner-tools', '/tool-list'],
            images: ['/image-compressor', '/image-resizer', '/jpg-to-png', '/png-to-jpg', '/webp-converter', '/png-to-webp', '/jpg-to-webp', '/image-cropper', '/image-rotator', '/image-batch-converter', '/passport-photo-maker'],
            videos: ['/videos', '/video-cropper', '/video-trimmer', '/video-filters', '/video-enhancer'],
            scanner: ['/document-scanner', '/qr-code-scanner', '/document-enhancer', '/ocr-text'],
            pdfs: ['/merge-pdf', '/split-pdf', '/compress-pdf', '/jpg-to-pdf', '/pdf-to-images', '/rotate-pdf', '/delete-pdf-pages', '/extract-pdf-pages', '/pdf-page-editor'],
            utility: ['/image-to-base64', '/base64-to-image']
        };

        function normalizePath(path: unknown): string {
            let normalized = String(path || '/').split('?')[0].split('#')[0];
            if (normalized.length > 1) normalized = normalized.replace(/\/+$/, '');
            return normalized || '/';
        }

        function categoryForPath(path: unknown): string {
            const currentPath = normalizePath(path);
            for (const [category, routes] of Object.entries(categoryRoutes)) {
                if (routes.includes(currentPath)) return category;
            }
            return 'overview';
        }

        function setCategory(category: string, options: { openMobile?: boolean; persist?: boolean } = {}): void {
            const targetCategory = categoryRoutes[category] ? category : 'overview';

            serverButtons.forEach(button => {
                const active = button.dataset.category === targetCategory;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', active ? 'true' : 'false');
                button.tabIndex = active ? 0 : -1;
            });

            sidebarSections.forEach(section => {
                const active = section.dataset.category === targetCategory;
                section.classList.toggle('active', active);
                section.setAttribute('aria-hidden', active ? 'false' : 'true');
            });

            if (discordShell && window.matchMedia('(max-width: 899px)').matches) {
                setMobileMenuOpen(options.openMobile === true);
            }

            if (options.persist !== false) {
                try {
                    localStorage.setItem(storageKey, JSON.stringify({ lastCategory: targetCategory }));
                } catch (err) {}
            }
        }

        serverButtons.forEach(button => {
            button.addEventListener('click', () => {
                setCategory(button.dataset.category || 'overview', { openMobile: true });
            });

            button.addEventListener('keydown', (event: KeyboardEvent) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                const currentIndex = serverButtons.indexOf(button);
                const direction = event.key === 'ArrowRight' ? 1 : -1;
                const next = serverButtons[(currentIndex + direction + serverButtons.length) % serverButtons.length];
                next.focus();
                setCategory(next.dataset.category || 'overview', { openMobile: true });
            });
        });

        mobileMenuButton?.addEventListener('click', () => {
            setMobileMenuOpen(mobileMenuButton.getAttribute('aria-expanded') !== 'true');
        });

        document.querySelectorAll<HTMLAnchorElement>('.channel-item').forEach(link => {
            if (normalizePath(link.pathname) === normalizePath(window.location.pathname)) {
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');
            }
        });

        setCategory(categoryForPath(window.location.pathname), { persist: false, openMobile: false });

        document.addEventListener('click', event => {
            if (!window.matchMedia('(max-width: 899px)').matches || !discordShell) return;
            const target = event.target instanceof Element ? event.target : null;
            if (!target) return;
            if (discordShell.contains(target) || mobileMenuButton?.contains(target)) return;
            setMobileMenuOpen(false);
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') setMobileMenuOpen(false);
        });
    }

    // --- 6. UI HELPERS (Dropzones & Sliders) ---
    function initUIEnhancements() {
        // Range slider live value updates
        document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(slider => {
            const valDisplay = document.getElementById(`${slider.id}-value`);
            if (valDisplay) {
                slider.addEventListener('input', () => {
                    valDisplay.textContent = slider.value + (valDisplay.dataset.unit || '');
                });
            }
        });

        // Dropzone file name preview
        document.querySelectorAll<HTMLElement>('.file-dropzone').forEach(dropzone => {
            const inputId = dropzone.dataset.input;
            const fileInput = document.getElementById(inputId) as HTMLInputElement | null;
            const filenameLabel = dropzone.querySelector('.dropzone-filename');

            if (fileInput && filenameLabel) {
                fileInput.addEventListener('change', () => {
                    if (fileInput.files && fileInput.files.length > 0) {
                        const names = Array.from(fileInput.files).map(f => f.name).join(', ');
                        filenameLabel.textContent = names;
                        filenameLabel.classList.add('text-indigo-400');
                    }
                });
            }
        });
    }

    // --- INITIALIZE ON DOM LOAD ---
    document.addEventListener('DOMContentLoaded', () => {
        initDynamicScripts();
        initTheme();
        initSearch();
        initNavigation();
        initUIEnhancements();
    });
})();