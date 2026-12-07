import React, { useRef } from 'react';
import {
  Text,
  StyleSheet,
  View,
  ViewStyle,
  TextStyle,
  Animated,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useThemeColors, gradients, radii } from '../../theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'amber' | 'emerald' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  style,
  textStyle,
  disabled,
}) => {
  const colors = useThemeColors();
  const isDark = colors.isDark;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: true,
      friction: 8,
      tension: 140,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
      tension: 140,
    }).start();
  };

  const getGradientColors = (): readonly [string, string, ...string[]] | null => {
    switch (variant) {
      case 'primary':
        return gradients.skyGlow;
      case 'amber':
        return gradients.amberGlow;
      case 'emerald':
        return gradients.emeraldGlow;
      case 'danger':
        return gradients.roseGlow;
      case 'secondary':
      default:
        return null;
    }
  };

  const getShadowColor = () => {
    switch (variant) {
      case 'amber':
        return '#F59E0B';
      case 'emerald':
        return '#10B981';
      case 'danger':
        return '#F43F5E';
      case 'primary':
        return '#0EA5E9';
      default:
        return '#000000';
    }
  };

  const getTextColor = () => {
    if (variant === 'secondary') {
      return colors.textMain;
    }
    return '#FFFFFF';
  };

  const gradientColors = getGradientColors();

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }], opacity: disabled ? 0.6 : 1 }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        style={styles.pressable}
      >
        {gradientColors ? (
          <LinearGradient
            colors={gradientColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.gradientContainer,
              size === 'sm' && styles.gradientContainerSm,
              size === 'lg' && styles.gradientContainerLg,
              {
                shadowColor: getShadowColor(),
                borderTopColor: 'rgba(255, 255, 255, 0.35)',
              },
            ]}
          >
            {icon && (
              <View style={[styles.iconOrb, size === 'sm' && styles.iconOrbSm]}>
                {icon}
              </View>
            )}
            <Text
              style={[
                styles.text,
                size === 'sm' && styles.textSm,
                { color: getTextColor() },
                textStyle,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {title}
            </Text>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.secondaryContainer,
              size === 'sm' && styles.secondaryContainerSm,
              size === 'lg' && styles.secondaryContainerLg,
              {
                backgroundColor: isDark ? '#141A28' : colors.bgSecondary,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            {icon && (
              <View style={[styles.iconOrb, size === 'sm' && styles.iconOrbSm, { backgroundColor: isDark ? '#1F293D' : colors.bgTertiary }]}>
                {icon}
              </View>
            )}
            <Text
              style={[
                styles.text,
                size === 'sm' && styles.textSm,
                { color: getTextColor() },
                textStyle,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {title}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  pressable: {
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  gradientContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderTopWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  gradientContainerSm: {
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  gradientContainerLg: {
    paddingVertical: 13,
    paddingHorizontal: 20,
  },
  secondaryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  secondaryContainerSm: {
    paddingVertical: 6,
    paddingHorizontal: 9,
  },
  secondaryContainerLg: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  iconOrb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  iconOrbSm: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: 5,
  },
  text: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  textSm: {
    fontSize: 11.5,
    letterSpacing: 0.1,
  },
});
