// Autolinking for apps that depend on @valeo/face-scan.
// iOS is switched off until Phase 3 adds the Swift side.
module.exports = {
  dependency: {
    platforms: {
      android: {
        sourceDir: './android',
        packageImportPath: 'import com.valeo.facescan.FaceScanPackage;',
        packageInstance: 'new FaceScanPackage()',
      },
      ios: null,
    },
  },
};
