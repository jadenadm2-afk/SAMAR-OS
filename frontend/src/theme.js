/** SAMAR visual identity (SRD §8): Dark Green primary, Green secondary, Gold accent, White backgrounds. */
export const colors = {
  darkGreen: '#1E5631',
  green: '#4E8B3A',
  lightGreen: '#E8F1E4',
  gold: '#E3A92B',
  lightGold: '#FBF3DF',
  blue: '#3A85C4',
  orange: '#D48C47',
  white: '#FFFFFF',
  bg: '#F6F8F5',
  text: '#1F2A22',
  danger: '#C0392B',
};

export const chartPalette = [colors.darkGreen, colors.gold, colors.blue, colors.orange, colors.green, '#8E6C8A', '#5B8E7D', '#B5543C'];

export const theme = {
  token: {
    colorPrimary: colors.darkGreen,
    colorSuccess: colors.green,
    colorWarning: colors.gold,
    colorInfo: colors.blue,
    colorError: colors.danger,
    colorLink: colors.darkGreen,
    colorBgLayout: colors.bg,
    borderRadius: 8,
    fontFamily: "'Cairo', 'Segoe UI', Tahoma, sans-serif",
    fontSize: 14,
  },
  components: {
    Layout: { siderBg: colors.darkGreen, headerBg: colors.white, headerPadding: '0 20px' },
    Menu: {
      darkItemBg: colors.darkGreen,
      darkSubMenuItemBg: '#174426',
      darkItemSelectedBg: colors.gold,
      darkItemSelectedColor: '#1F2A22',
      darkItemHoverBg: '#2C6B40',
    },
    Button: { primaryShadow: 'none' },
    Card: { headerFontSize: 15 },
    Table: { headerBg: colors.lightGreen, headerColor: colors.darkGreen },
  },
};
