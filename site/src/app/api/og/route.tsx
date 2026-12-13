import { ImageResponse } from 'next/og';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get('title') || 'JAPAN AI Documentation').slice(
    0,
    90
  );
  const section = (searchParams.get('section') || 'Documentation').slice(0, 32);

  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0b0d12',
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(231, 31, 25, 0.28), transparent 45%), radial-gradient(circle at 10% 90%, rgba(255, 255, 255, 0.06), transparent 40%)',
          padding: '64px 72px',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '16px',
              height: '16px',
              borderRadius: '9999px',
              backgroundColor: '#e71f19',
            }}
          />
          <div
            style={{
              fontSize: '28px',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            JAPAN AI
          </div>
          <div
            style={{
              fontSize: '24px',
              color: '#9ca3af',
              borderLeft: '1px solid #374151',
              paddingLeft: '16px',
            }}
          >
            Docs
          </div>
          <div
            style={{
              marginLeft: 'auto',
              fontSize: '20px',
              fontWeight: 600,
              color: '#fca5a5',
              backgroundColor: 'rgba(231, 31, 25, 0.16)',
              border: '1px solid rgba(231, 31, 25, 0.4)',
              borderRadius: '9999px',
              padding: '8px 20px',
            }}
          >
            {section}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '1020px',
          }}
        >
          <div
            style={{
              fontSize: title.length > 42 ? '48px' : '58px',
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: '-0.02em',
              color: '#f9fafb',
            }}
          >
            {title}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid #1f2937',
            paddingTop: '24px',
            fontSize: '22px',
            color: '#9ca3af',
          }}
        >
          <div>docs.japan-ai.co.jp</div>
          <div>Platform · Agent · Workflow & Tasks · Studio · Speech · Developers</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      },
    }
  );
}
