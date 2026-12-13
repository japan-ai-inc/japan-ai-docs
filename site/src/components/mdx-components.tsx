import defaultMdxComponents from 'fumadocs-ui/mdx';
import { Callout } from 'fumadocs-ui/components/callout';
import { Card, Cards } from 'fumadocs-ui/components/card';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import type { MDXComponents } from 'mdx/types';
import { OpenAPIPage } from '@/components/api-page';
import { DomainIcon } from '@/components/domain-icons';
import type { OpenAPIPageProps } from 'fumadocs-openapi/ui';

export function getMDXComponents(
  components?: MDXComponents,
  preloaded?: OpenAPIPageProps extends { preloaded: infer P } ? P : unknown
): MDXComponents {
  return {
    ...defaultMdxComponents,
    Callout,
    Card,
    Cards,
    Tab,
    Tabs,
    DomainIcon,
    OpenAPIPage: (props: Record<string, unknown>) => (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <OpenAPIPage {...(preloaded ? { preloaded } : {})} {...(props as any)} />
    ),
    ...components,
  };
}
