import React from 'react';
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import Theme from '../../constants/theme';

interface TabItem {
  id: string;
  label: string;
  icon: string;
  active?: boolean;
  onPress: () => void;
}

interface TabBarProps {
  tabs: TabItem[];
}

const TabBar: React.FC<TabBarProps> = ({ tabs }) => {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[
              styles.tabItem,
              tab.active && styles.activeTab
            ]}
            onPress={tab.onPress}
            activeOpacity={0.7}
          >
            <Text style={[
              styles.tabIcon,
              tab.active && styles.activeTabIcon
            ]}>
              {tab.icon}
            </Text>
            <Text style={[
              styles.tabLabel,
              tab.active && styles.activeTabLabel
            ]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: Theme.colors.surface,
  },
  container: {
    ...Theme.components.navigation.tabBar,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabItem: {
    ...Theme.components.navigation.tabItem,
    alignItems: 'center',
    flex: 1,
    paddingVertical: 8,
  },
  activeTab: {
    backgroundColor: Theme.colors.primaryLight,
    borderRadius: 8,
  },
  tabIcon: {
    fontSize: 20,
    marginBottom: 2,
    color: Theme.colors.textSecondary,
  },
  activeTabIcon: {
    color: Theme.colors.primary,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: Theme.colors.textSecondary,
  },
  activeTabLabel: {
    color: Theme.colors.primary,
    fontWeight: '600',
  },
});

export default TabBar;
