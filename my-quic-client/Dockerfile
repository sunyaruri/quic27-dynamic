FROM ubuntu:24.04

RUN apt-get update && \
  apt-get install -y wget curl net-tools iputils-ping tcpdump ethtool iperf iproute2 \
  iperf3 python3 dnsutils && \
  apt-get autoremove -y && apt-get clean -y && \
  rm -rf /var/lib/apt/lists/*

# Copy setup and run scripts
COPY setup.sh .
RUN chmod +x setup.sh

COPY run_endpoint.sh .
RUN chmod +x run_endpoint.sh

# Download wait-for-it script
RUN wget https://raw.githubusercontent.com/vishnubob/wait-for-it/master/wait-for-it.sh && chmod +x wait-for-it.sh

# Copy pre-built binaries (built locally)
COPY quic-client /usr/local/bin/quic-client
RUN chmod +x /usr/local/bin/quic-client

COPY quic-server /usr/local/bin/quic-server
RUN chmod +x /usr/local/bin/quic-server

ENTRYPOINT [ "/run_endpoint.sh" ]
