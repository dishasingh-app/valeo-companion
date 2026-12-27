import React from 'react';
import { ScrollView, View } from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton, T } from '../../components/ui';
import { makeStyles, spacing, useTheme } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';

// Placeholder page for menu items (privacy policy, terms, profile...).
// Swap the body for real content or a web view once the copy exists.
export function DocumentScreen() {
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Document'>>();
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.root}>
      <SafeAreaView edges={['top']} style={s.flex}>
        <View style={s.header}>
          <BackButton onPress={() => navigation.goBack()} />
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

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: 20, paddingVertical: spacing.sm },
  scroll: { paddingHorizontal: 20, paddingBottom: 60 },
  body: { marginTop: spacing.md },
}));
