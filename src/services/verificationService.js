import api from "./api";

const verificationService = {
  async requestOtp(payload) {
    return api.post("/verification/request", payload);
  },

  async confirmOtp(payload) {
    return api.post("/verification/confirm", payload);
  },
};

export default verificationService;
