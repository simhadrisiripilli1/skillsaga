import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge, Button, Card } from '../components/ui/index.js';

export function NotFound() {
  const { isAuthenticated, theme } = useAuth();

  return (
    <div className="max-w-lg mx-auto py-12 text-center">
      <Card className="space-y-5 py-10">
        <Badge tone="warning" icon={theme.icons.chapter}>
          404 · Off the map
        </Badge>
        <div className="text-6xl font-extrabold" style={{ fontFamily: 'var(--font-display)', color: 'var(--primary)' }}>
          404
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold">
            This {theme.words.topic.toLowerCase()} does not exist
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Looks like you wandered past the edge of your {theme.words.chapter.toLowerCase()} map. Let us head back to solid ground.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to={isAuthenticated ? '/dashboard' : '/'}>
            <Button size="lg">
              {isAuthenticated ? 'Back to dashboard' : 'Back to home'} →
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
