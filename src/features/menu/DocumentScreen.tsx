import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { T } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { colors, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';

// Placeholder page for menu items (privacy policy, terms, profile...).
// Swap the body for real content or a web view once the copy exists.
export function DocumentScreen() {
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Document'>>();
  return (
    <View style={s.root}>
      <SafeAreaView edges={['top']} style={s.flex}>
        <View style={s.header}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Icon name="back" size={20} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.scroll}>
          <T v="title">{params.title}</T>
          <T color={colors.inkMuted} style={s.body}>
            {' '}
          </T>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: 60 },
  body: { marginTop: spacing.md },
});
