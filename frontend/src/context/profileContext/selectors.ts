const contextSelectors = (state: any) => {
  return {
    isModalOpen: () => {
      return state.isModalOpen;
    },
    isPanelOpen: () => {
      return state.isPanelOpen;
    },
  };
};

export default contextSelectors;
