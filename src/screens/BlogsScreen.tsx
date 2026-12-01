import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Card, EmptyView } from '../components';
import { BLOGS_PAGE } from '../content/blogs';
import { colors, MIN_TOUCH, radius, spacing } from '../theme';

type Post = (typeof BLOGS_PAGE.posts)[number];

function PostCard({ post }: { post: Post }) {
  const [open, setOpen] = useState(false);
  return (
    <Card
      style={styles.card}
      onPress={() => setOpen(o => !o)}
      accessibilityLabel={`${post.title}. ${open ? 'Collapse' : 'Read article'}`}>
      <AppText variant="caption" color={colors.gold}>
        {post.category.toUpperCase()}
      </AppText>
      <AppText variant="h3">{post.title}</AppText>
      <AppText variant="caption" color={colors.muted} style={styles.meta}>
        {post.author} {'\u00B7'} {post.date} {'\u00B7'} {post.readTime}
      </AppText>
      <AppText color={colors.body}>{open ? post.content : post.excerpt}</AppText>
      <AppText variant="label" color={colors.primary} style={styles.more}>
        {open ? 'Show less' : 'Read more'}
      </AppText>
    </Card>
  );
}

export function BlogsScreen() {
  const [category, setCategory] = useState<string>('All');
  const posts = useMemo(
    () => (category === 'All' ? BLOGS_PAGE.posts : BLOGS_PAGE.posts.filter(p => p.category === category)),
    [category],
  );

  return (
    <FlatList
      style={styles.root}
      contentContainerStyle={styles.content}
      data={posts}
      keyExtractor={p => String(p.id)}
      renderItem={({ item }) => <PostCard post={item} />}
      ListHeaderComponent={
        <View>
          <AppText variant="h1" color={colors.primary}>
            {BLOGS_PAGE.heading}
          </AppText>
          <AppText color={colors.body} style={styles.intro}>
            {BLOGS_PAGE.intro}
          </AppText>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={BLOGS_PAGE.categories}
            keyExtractor={c => c}
            style={styles.chips}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setCategory(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: category === item }}
                style={[styles.chip, category === item && styles.chipOn]}>
                <AppText variant="label" color={category === item ? colors.white : colors.primary}>
                  {item}
                </AppText>
              </Pressable>
            )}
          />
        </View>
      }
      ListEmptyComponent={<EmptyView title="No articles in this category yet" />}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pageBg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  intro: { marginTop: spacing.sm, marginBottom: spacing.lg },
  chips: { marginBottom: spacing.lg },
  chip: {
    minHeight: MIN_TOUCH - 8,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    marginRight: spacing.sm,
  },
  chipOn: { backgroundColor: colors.primary },
  card: { marginBottom: spacing.md },
  meta: { marginVertical: spacing.xs },
  more: { marginTop: spacing.sm },
});
