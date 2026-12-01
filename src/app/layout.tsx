import type { Metadata } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'DevFlow | Modern Developer Workspace',
  description:
    'Multi-account GitHub project management, Kanban, Roadmap timeline, and Department Request Portal on Dell PowerEdge R750.',
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('devflow-theme');
    var meta = document.querySelector('meta[name="color-scheme"]');
    var useDark = false;
    if (saved === 'dark') {
      useDark = true;
    } else if (saved === 'system') {
      useDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    if (useDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      if (meta) meta.setAttribute('content', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
      if (meta) meta.setAttribute('content', 'light');
    }
  } catch (e) {}
})();
`;

const speculationRulesJson = JSON.stringify({
  prefetch: [
    {
      tag: 'devflow-cross-shell',
      urls: ['/', '/portal', '/clients?tab=requests'],
      eagerness: 'moderate',
    },
  ],
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{ __html: speculationRulesJson }}
        />
      </head>
      <body className="antialiased min-h-screen bg-app text-text-primary">
        {children}
      </body>
    </html>
  );
}
