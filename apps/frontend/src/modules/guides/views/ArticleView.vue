<script setup lang="ts">
/**
 * A guide for game masters (`/anleitungen/<name>`, `/en/guides/<name>`): for whom it is, its
 * contents and the text of its Markdown file (`articles/<language>/<id>.md`, loaded by the route)
 * in the shared `GuidePage`. Pictures show once their files exist.
 */
import { computed } from "vue";

import Icon from "@/components/base/Icon.vue";
import type { MenuChapter } from "@/components/layout/PublicMenu.vue";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { absoluteUrl } from "@/core/seo/site";

import type { Block } from "../articles/articleText";
import { articlePicture, articlePreview, loadedArticle } from "../articles/articles";
import { ARTICLE_RELATED, type ArticleId, articleKey, articleOf } from "../articles/catalog";
import ArticleBookmark from "../components/ArticleBookmark.vue";
import ArticleInline from "../components/ArticleInline.vue";
import GuidePage from "../components/GuidePage.vue";
import { type GuideContent, type GuideLinks, useGuideLinks } from "../guidePages";

const props = defineProps<{ article: ArticleId }>();

const { t } = useAppI18n();
const format = useFormat();
const { language, articleLinks, templateLinks, toolLinks } = useGuideLinks();

const entry = computed(() => articleOf(props.article));
const text = computed(() => loadedArticle(props.article, language.value));
const picture = computed(() => articlePicture(entry.value.picture));
const headings = computed(() => text.value.blocks.filter((block): block is Extract<Block, { kind: "heading" }> => block.kind === "heading"));
const chapters = computed<MenuChapter[]>(() => headings.value.map((heading) => ({ section: heading.id, icon: "ui-scroll", label: { text: heading.text } })));
const blocks = computed(() => text.value.blocks.filter((block) => block.kind !== "figure" || articlePicture(block.name)));

const content = computed<GuideContent>(() => {
  const { title, description, name, subline, lead, bridge, faq } = text.value;
  return { name, crumb: t(articleKey(props.article, "name")), subline, lead, bridge, faq, meta: { title, description } };
});
const structuredData = computed(() => {
  const publisher = { "@type": "Organization", name: t("common.app.name"), url: absoluteUrl("/") };
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: text.value.name,
      description: text.value.description,
      inLanguage: language.value,
      datePublished: entry.value.published,
      dateModified: entry.value.modified,
      author: publisher,
      publisher,
      ...(picture.value ? { image: absoluteUrl(picture.value) } : {}),
    },
  ];
});
const related = computed<GuideLinks[]>(() => {
  const { articles, templates, tools } = ARTICLE_RELATED[props.article];
  return [
    { title: t("guides.articlePage.related"), links: articleLinks(articles) },
    { title: t("guides.page.relatedTemplates"), links: templateLinks(templates) },
    { title: t("guides.templatePage.tools"), links: toolLinks(tools) },
  ];
});
</script>

<template>
  <GuidePage
    :id="article"
    area="articles"
    :content="content"
    :page="entry.route"
    :related="related"
    :structured-data="structuredData"
    :srd="entry.srd"
    :chapters="chapters"
    :preview="articlePreview(entry.picture)"
  >
    <ArticleBookmark
      :sections="headings"
      :article="article"
    />
    <img
      v-if="picture"
      :src="picture"
      alt=""
      width="1600"
      height="900"
      class="h-auto w-full rounded-card border border-line shadow-soft"
    >

    <article class="card px-5 py-5 md:px-7 md:py-6">
      <p class="flex items-start gap-3 text-ink-2">
        <Icon
          name="ui-compass"
          :size="24"
          class="mt-0.5 shrink-0 text-brand"
        />
        <span><strong class="font-semibold text-heading">{{ t("guides.articlePage.audience") }}</strong> <ArticleInline :text="text.audience" /></span>
      </p>
      <nav
        class="mt-5 border-t border-line pt-4 lg:hidden"
        aria-labelledby="article-contents"
      >
        <h2
          id="article-contents"
          class="section-title"
        >
          {{ t("guides.articlePage.contents") }}
        </h2>
        <ol class="mt-2 gap-x-8 md:columns-2">
          <li
            v-for="heading in headings"
            :key="heading.id"
            class="break-inside-avoid"
          >
            <RouterLink
              data-track="articles.contents"
              :data-track-detail="article"
              :to="{ hash: `#${heading.id}` }"
              class="inline-flex min-h-11 items-center text-brand hover:underline md:min-h-9"
            >
              {{ heading.text }}
            </RouterLink>
          </li>
        </ol>
      </nav>
    </article>

    <article class="card px-5 py-5 md:px-10 md:py-9">
      <div class="mx-auto flex max-w-180 flex-col gap-4 text-[1.0625rem] leading-relaxed text-ink">
        <template
          v-for="(block, index) in blocks"
          :key="index"
        >
          <h2
            v-if="block.kind === 'heading'"
            :id="block.id"
            class="section-title scroll-mt-24"
            :class="index ? 'mt-6' : ''"
          >
            {{ block.text }}
          </h2>
          <p v-else-if="block.kind === 'paragraph'">
            <ArticleInline :text="block.text" />
          </p>
          <blockquote
            v-else-if="block.kind === 'quote'"
            class="flex flex-col gap-3 rounded-r-card border-l-4 border-gold bg-parchment px-5 py-4 text-ink-2"
          >
            <p
              v-for="(paragraph, line) in block.paragraphs"
              :key="line"
            >
              <ArticleInline :text="paragraph" />
            </p>
          </blockquote>
          <figure v-else-if="block.kind === 'figure'">
            <img
              :src="articlePicture(block.name)"
              :alt="block.alt"
              width="1200"
              height="800"
              loading="lazy"
              class="h-auto w-full rounded-card border border-line shadow-soft"
            >
          </figure>
          <div
            v-else-if="block.kind === 'table'"
            class="overflow-x-auto"
          >
            <table
              class="w-full text-left text-[1rem]"
              :class="{ 'min-w-120': block.head.length > 3 }"
            >
              <thead>
                <tr class="border-b border-line-strong text-heading">
                  <th
                    v-for="(cell, column) in block.head"
                    :key="column"
                    scope="col"
                    class="py-2 pr-4"
                  >
                    <ArticleInline :text="cell" />
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line text-ink-2">
                <tr
                  v-for="(row, line) in block.rows"
                  :key="line"
                >
                  <td
                    v-for="(cell, column) in row"
                    :key="column"
                    class="py-2.5 pr-4 align-top"
                  >
                    <ArticleInline :text="cell" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <component
            :is="block.ordered ? 'ol' : 'ul'"
            v-else-if="block.kind === 'list'"
            class="flex flex-col gap-2"
            :class="block.checks ? '' : [block.ordered ? 'list-decimal' : 'list-disc', 'pl-6']"
          >
            <li
              v-for="(item, line) in block.items"
              :key="line"
              :class="{ 'flex items-start gap-3': block.checks }"
            >
              <Icon
                v-if="block.checks"
                name="ui-check"
                :size="20"
                class="mt-1 shrink-0 text-brand"
              />
              <span><ArticleInline :text="item" /></span>
            </li>
          </component>
        </template>
        <p class="mt-4 text-[0.875rem] text-ink-3">
          {{ t("guides.articlePage.updated", { date: format.date(`${entry.modified}T12:00:00Z`, "dateLong") }) }}
        </p>
      </div>
    </article>
  </GuidePage>
</template>
